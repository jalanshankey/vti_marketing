import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const VERIFIED_SAME_ORIGIN_HOSTS = new Set(['vti-marketing.vercel.app']);
const currentHost =
  typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
const useSameOriginProxy =
  String(import.meta.env.VITE_USE_SAME_ORIGIN_AUTH_PROXY || '').toLowerCase() === 'true';
const rawEnvAuthDomain = (
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined
)?.trim();
const resolvedAuthDomain =
  useSameOriginProxy && rawEnvAuthDomain
    ? rawEnvAuthDomain.replace(/^https?:\/\//i, '').split('/')[0].trim()
    : VERIFIED_SAME_ORIGIN_HOSTS.has(currentHost)
      ? currentHost
      : firebaseConfig.authDomain;

export const ACTIVE_AUTH_DOMAIN = resolvedAuthDomain;

const app = getApps().length
  ? getApps()[0]
  : initializeApp({
      ...firebaseConfig,
      authDomain: resolvedAuthDomain,
    });
export const auth = getAuth(app);

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

const provider = new GoogleAuthProvider();
SCOPES.forEach((s) => provider.addScope(s));
provider.setCustomParameters({ prompt: 'select_account' });

export type AuthState =
  | 'INITIALISING'
  | 'SIGNED_OUT'
  | 'FIREBASE_AUTHENTICATED'
  | 'GOOGLE_TOKEN_PENDING'
  | 'AUTHENTICATED'
  | 'ERROR';

export interface AuthSnapshot {
  state: AuthState;
  user: User | null;
  hasToken: boolean;
  error: string | null;
}

type AuthListener = (snapshot: AuthSnapshot) => void;

// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let currentFirebaseUser: User | null = null;
let currentState: AuthState = 'INITIALISING';
let currentError: string | null = null;

// Single-flight & concurrency guards
let redirectSettled = false;
let redirectCheckPromise: Promise<void> | null = null;
let redirectErrorMessage: string | null = null;
let redirectReturnedWithoutToken = false;
let inFlightOAuth = false;

// Non-sensitive redirect loop guard (stores only a numeric timestamp — never tokens or user data)
const RECOVERY_MARKER_KEY = 'vti_oauth_recovery_ts';
const RECOVERY_COOLDOWN_MS = 90_000;

const listeners = new Set<AuthListener>();

const logTransition = (from: AuthState, to: AuthState, reason: string) => {
  console.info(`[VTI Auth] ${from} -> ${to} (${reason})`);
};

const getSnapshot = (): AuthSnapshot => ({
  state: currentState,
  user: currentFirebaseUser,
  hasToken: Boolean(cachedAccessToken),
  error: currentError,
});

const notifyListeners = () => {
  const snapshot = getSnapshot();
  listeners.forEach((listener) => {
    try {
      listener(snapshot);
    } catch {
      // ignore listener errors
    }
  });
};

const setState = (next: AuthState, reason: string, error: string | null = null) => {
  const prev = currentState;
  const changed = prev !== next || currentError !== error;
  currentState = next;
  currentError = error;
  if (prev !== next) {
    logTransition(prev, next, reason);
  }
  if (changed) {
    notifyListeners();
  }
};

const hasRecentRecoveryAttempt = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(RECOVERY_MARKER_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < RECOVERY_COOLDOWN_MS;
  } catch {
    return false;
  }
};

const markRecoveryAttempt = () => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(RECOVERY_MARKER_KEY, String(Date.now()));
  } catch {
    // ignore storage errors
  }
};

const clearRecoveryAttempt = () => {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RECOVERY_MARKER_KEY);
  } catch {
    // ignore storage errors
  }
};

const isInsideIframe = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
};

/**
 * Third-party storage partitioning in Chrome/Safari causes cross-origin
 * signInWithRedirect() flows (e.g. *.vercel.app -> *.firebaseapp.com) to drop
 * the redirect state and return null from getRedirectResult().
 */
const isSameOriginAuthDomain = (): boolean => {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const domain = resolvedAuthDomain.toLowerCase().split(':')[0];
  return host === domain;
};

const formatAuthError = (err: unknown): string => {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In. Please add it under Firebase Authentication → Authorized domains.';
    case 'auth/popup-blocked':
      return 'The Google Sign-In popup was blocked by your browser. Please allow pop-ups for this site or open it in a new tab and try again.';
    case 'auth/popup-closed-by-user':
      return 'The sign-in window was closed before completing login. Please try again.';
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'Sign-in was cancelled. Please try again.';
    case 'auth/network-request-failed':
      return 'Network error during Google Sign-In. Please check your connection and try again.';
    case 'auth/web-storage-unsupported':
      return 'Browser storage is required to complete Google Sign-In. Please allow cookies/storage and try again.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled for this Firebase project.';
    case 'auth/missing-initial-state':
    case 'auth/argument-error':
    case 'auth/internal-error':
      return 'Google Sign-In session could not be verified. Please try signing in again.';
    default: {
      const msg = (err as Error)?.message || '';
      const suffix = code ? ` (${code})` : '';
      return msg && !/token|secret|credential/i.test(msg)
        ? `${msg}${msg.includes(code) ? '' : suffix}`
        : `Google Sign-In could not be completed${suffix}. Please try again.`;
    }
  }
};

/**
 * Processes getRedirectResult(auth) exactly once per page load.
 * Extracts the Google Sheets OAuth access token into memory when present.
 */
const ensureRedirectResultChecked = (): Promise<void> => {
  if (!redirectCheckPromise) {
    console.info('[VTI Auth] Checking getRedirectResult (single-flight)');
    redirectCheckPromise = (async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result) {
          currentFirebaseUser = result.user;
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (credential?.accessToken) {
            cachedAccessToken = credential.accessToken;
            redirectErrorMessage = null;
            redirectReturnedWithoutToken = false;
            clearRecoveryAttempt();
            console.info('[VTI Auth] Redirect result succeeded with Sheets access token');
          } else {
            cachedAccessToken = null;
            redirectReturnedWithoutToken = true;
            redirectErrorMessage =
              'Google returned a sign-in session without a Sheets access token. Please click below to grant access.';
            console.info('[VTI Auth] Redirect result missing Google OAuth access token');
          }
        } else {
          console.info('[VTI Auth] No pending redirect result');
        }
      } catch (err) {
        const code = (err as { code?: string })?.code || 'unknown';
        console.info(`[VTI Auth] getRedirectResult failed (${code})`);
        // Ignore storage-unsupported noise in iframes when no redirect was actually initiated
        if (code !== 'auth/web-storage-unsupported' || hasRecentRecoveryAttempt()) {
          cachedAccessToken = null;
          redirectReturnedWithoutToken = true;
          redirectErrorMessage = formatAuthError(err);
        }
      } finally {
        redirectSettled = true;
        inFlightOAuth = false;
      }
    })();
  }
  return redirectCheckPromise;
};

/**
 * Starts a single guarded signInWithRedirect() recovery flow to obtain a fresh
 * Google Sheets access token for an already-authenticated Firebase user.
 */
export const recoverGoogleToken = async (): Promise<void> => {
  if (inFlightOAuth) {
    console.info('[VTI Auth] Token recovery skipped (OAuth request already in flight)');
    return;
  }
  if (!currentFirebaseUser && !auth.currentUser) {
    setState('SIGNED_OUT', 'cannot recover token without Firebase user');
    return;
  }
  if (hasRecentRecoveryAttempt()) {
    console.info('[VTI Auth] Auto-recovery skipped (recent redirect attempt already occurred)');
    clearRecoveryAttempt();
    setState(
      'ERROR',
      'redirect recovery loop prevented',
      'Automatic Google Sheets authorization did not complete. Please click below to reconnect Google Sheets.'
    );
    return;
  }

  inFlightOAuth = true;
  markRecoveryAttempt();
  setState('GOOGLE_TOKEN_PENDING', 'initiating signInWithRedirect token recovery');

  try {
    await signInWithRedirect(auth, provider);
    // Browser navigates away to Google OAuth; redirect result is handled on return.
  } catch (err) {
    inFlightOAuth = false;
    clearRecoveryAttempt();
    const code = (err as { code?: string })?.code || 'unknown';
    console.info(`[VTI Auth] signInWithRedirect recovery failed (${code})`);
    setState('ERROR', `token recovery failed (${code})`, formatAuthError(err));
  }
};

/**
 * Reconciles separate Firebase Auth state and in-memory Google Sheets token state
 * once getRedirectResult() has settled.
 */
const reconcileAuthState = (reason: string) => {
  if (!redirectSettled) return;

  const user = currentFirebaseUser ?? auth.currentUser;
  currentFirebaseUser = user;

  // 1. Both Firebase user and in-memory Google Sheets token are available
  if (user && cachedAccessToken) {
    inFlightOAuth = false;
    clearRecoveryAttempt();
    setState('AUTHENTICATED', reason, null);
    return;
  }

  // 2. No Firebase session
  if (!user) {
    cachedAccessToken = null;
    inFlightOAuth = false;
    if (redirectErrorMessage) {
      const msg = redirectErrorMessage;
      redirectErrorMessage = null;
      redirectReturnedWithoutToken = false;
      clearRecoveryAttempt();
      setState('ERROR', 'redirect failed while signed out', msg);
      return;
    }
    setState('SIGNED_OUT', reason, null);
    return;
  }

  // 3. Firebase user IS authenticated, but in-memory Google Sheets token is missing
  if (inFlightOAuth) {
    setState('GOOGLE_TOKEN_PENDING', 'waiting for in-flight OAuth flow');
    return;
  }

  // If a redirect just returned with an error or without a token, stop and let the user retry manually
  if (redirectErrorMessage || redirectReturnedWithoutToken) {
    const msg =
      redirectErrorMessage ||
      'Google Sheets authorization is required to continue. Please reconnect below.';
    redirectErrorMessage = null;
    redirectReturnedWithoutToken = false;
    clearRecoveryAttempt();
    setState('ERROR', 'redirect returned without usable Sheets token', msg);
    return;
  }

  // If a recovery redirect was already attempted recently on this browser session, do not loop
  if (hasRecentRecoveryAttempt()) {
    clearRecoveryAttempt();
    setState(
      'ERROR',
      'recovery redirect completed without token',
      'We could not restore your Google Sheets access token automatically. Please click below to authorize Google Sheets.'
    );
    return;
  }

  // Separate state transition: Firebase is authenticated, Sheets token is missing
  setState('FIREBASE_AUTHENTICATED', 'Firebase user restored without in-memory Sheets token');

  // Inside cross-origin iframes (embedded preview) or when authDomain differs from the current
  // host (e.g. *.vercel.app using *.firebaseapp.com), modern browsers partition storage and
  // redirect auth drops the Google token. Stay at FIREBASE_AUTHENTICATED so one click authorizes cleanly.
  if (isInsideIframe()) {
    console.info('[VTI Auth] Skipping automatic redirect inside iframe; awaiting user click');
    return;
  }

  if (!isSameOriginAuthDomain()) {
    console.info(
      '[VTI Auth] Skipping automatic redirect (cross-origin authDomain; configure VITE_FIREBASE_AUTH_DOMAIN for same-origin redirect)'
    );
    return;
  }

  // When authDomain matches the current host (first-party proxy active), auto-recover via redirect
  void recoverGoogleToken();
};

/**
 * Initializes Firebase Auth listener and single-flight redirect result resolution.
 * Emits AuthSnapshot transitions to the subscriber.
 */
export const initAuth = (onStateChange: AuthListener): (() => void) => {
  listeners.add(onStateChange);
  onStateChange(getSnapshot());

  const unsubscribe = onAuthStateChanged(auth, (user: User | null) => {
    currentFirebaseUser = user;
    console.info(
      `[VTI Auth] onAuthStateChanged (${user ? 'firebase user present' : 'no firebase user'})`
    );
    if (!redirectSettled) return;
    reconcileAuthState(user ? 'firebase session changed' : 'firebase signed out');
  });

  void ensureRedirectResultChecked().then(() => {
    reconcileAuthState('redirect check settled');
  });

  return () => {
    listeners.delete(onStateChange);
    unsubscribe();
  };
};

/**
 * Explicit user-initiated Google Sign-In / Sheets authorization.
 * Uses signInWithRedirect() when requested or when window.open is unavailable,
 * and signInWithPopup() in popup-capable environments (including embedded iframes).
 */
export const googleSignIn = async (options?: {
  preferRedirect?: boolean;
}): Promise<{ user: User; accessToken: string } | null> => {
  if (inFlightOAuth) {
    console.info('[VTI Auth] Sign-in skipped (OAuth request already in flight)');
    return null;
  }

  inFlightOAuth = true;
  redirectErrorMessage = null;
  redirectReturnedWithoutToken = false;
  setState('GOOGLE_TOKEN_PENDING', 'user initiated Google authorization');

  const canUsePopup =
    typeof window !== 'undefined' && typeof window.open === 'function';
  const useRedirect = Boolean(options?.preferRedirect) || !canUsePopup;

  if (useRedirect) {
    markRecoveryAttempt();
    try {
      await signInWithRedirect(auth, provider);
      return null;
    } catch (err) {
      inFlightOAuth = false;
      clearRecoveryAttempt();
      const message = formatAuthError(err);
      const code = (err as { code?: string })?.code || 'unknown';
      console.info(`[VTI Auth] signInWithRedirect failed (${code})`);
      setState('ERROR', `redirect sign-in failed (${code})`, message);
      throw new Error(message);
    }
  }

  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain a Google Sheets access token. Please try again.');
    }
    cachedAccessToken = credential.accessToken;
    currentFirebaseUser = result.user;
    inFlightOAuth = false;
    clearRecoveryAttempt();
    setState('AUTHENTICATED', 'popup sign-in succeeded with Sheets token', null);
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (err) {
    const code = (err as { code?: string })?.code || 'unknown';
    const rawMsg = (err as Error)?.message || '';
    const windowOpenUnavailable = /window\.open is not a function/i.test(rawMsg);
    const shouldFallbackToRedirect =
      windowOpenUnavailable ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      (code === 'auth/popup-blocked' && !isInsideIframe());

    if (shouldFallbackToRedirect) {
      console.info(`[VTI Auth] Falling back to signInWithRedirect (${code})`);
      markRecoveryAttempt();
      try {
        await signInWithRedirect(auth, provider);
        return null;
      } catch (redirectErr) {
        inFlightOAuth = false;
        clearRecoveryAttempt();
        const message = formatAuthError(redirectErr);
        setState('ERROR', 'redirect fallback failed', message);
        throw new Error(message);
      }
    }

    inFlightOAuth = false;
    clearRecoveryAttempt();
    const message = formatAuthError(err);
    console.info(`[VTI Auth] popup sign-in failed (${code})`);
    setState(
      currentFirebaseUser ? 'FIREBASE_AUTHENTICATED' : 'ERROR',
      `popup sign-in failed (${code})`,
      message
    );
    throw new Error(message);
  }
};

/**
 * Called when backend returns 401 (expired Google Sheets OAuth access token).
 * Clears only the in-memory token and pauses at FIREBASE_AUTHENTICATED (or SIGNED_OUT)
 * so the user can re-authorize cleanly without entering an automatic redirect loop.
 */
export const handleTokenExpired = () => {
  cachedAccessToken = null;
  inFlightOAuth = false;
  clearRecoveryAttempt();
  const nextState: AuthState = currentFirebaseUser ? 'FIREBASE_AUTHENTICATED' : 'SIGNED_OUT';
  setState(
    nextState,
    'Google Sheets access token expired (401)',
    'Your Google Sheets session expired. Please authorize Google Sheets again.'
  );
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const getAccessToken = (): string | null => cachedAccessToken;
export const getCurrentUser = (): User | null => currentFirebaseUser;

export const logout = async () => {
  inFlightOAuth = false;
  redirectErrorMessage = null;
  redirectReturnedWithoutToken = false;
  clearRecoveryAttempt();
  cachedAccessToken = null;
  currentFirebaseUser = null;
  await auth.signOut();
  setState('SIGNED_OUT', 'user logged out', null);
};

