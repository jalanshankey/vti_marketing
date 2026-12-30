import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  signInWithRedirect,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

const provider = new GoogleAuthProvider();
SCOPES.forEach((s) => provider.addScope(s));
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Strictly in-memory OAuth access token cache (never stored in localStorage/sessionStorage)
let cachedAccessToken: string | null = null;
let currentFirebaseUser: User | null = null;

// Single-flight redirect check so StrictMode double-mounts or listener races never consume
// getRedirectResult(auth) more than once or trigger premature auth failure.
let redirectSettled = false;
let redirectErrorMessage: string | null = null;
let redirectCheckPromise: Promise<void> | null = null;

const formatAuthError = (err: unknown): string => {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In. Please verify it in Firebase Authentication settings.';
    case 'auth/network-request-failed':
      return 'Network error during Google Sign-In. Please check your connection and try again.';
    case 'auth/web-storage-unsupported':
      return 'Browser storage is required to complete the Google Sign-In redirect. Please enable cookies and try again.';
    case 'auth/user-cancelled':
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled. Please try again.';
    case 'auth/missing-initial-state':
    case 'auth/argument-error':
    case 'auth/internal-error':
      return 'Your sign-in session expired during redirect. Please try signing in again.';
    default: {
      const msg = (err as Error)?.message || '';
      return msg && !/token|secret|credential/i.test(msg)
        ? msg
        : 'Google Sign-In could not be completed. Please try again.';
    }
  }
};

const ensureRedirectResultChecked = (): Promise<void> => {
  if (!redirectCheckPromise) {
    redirectCheckPromise = (async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result) {
          const credential = GoogleAuthProvider.credentialFromResult(result);
          if (credential?.accessToken) {
            cachedAccessToken = credential.accessToken;
            currentFirebaseUser = result.user;
            redirectErrorMessage = null;
          } else {
            cachedAccessToken = null;
            currentFirebaseUser = result.user;
            redirectErrorMessage =
              'Could not obtain a Google Sheets access token. Please try signing in again.';
          }
        }
      } catch (err) {
        cachedAccessToken = null;
        redirectErrorMessage = formatAuthError(err);
      } finally {
        redirectSettled = true;
        isSigningIn = false;
      }
    })();
  }
  return redirectCheckPromise;
};

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
  onAuthError?: (message: string) => void
) => {
  let active = true;

  const emitState = (user: User | null) => {
    if (!active || !redirectSettled) return;

    currentFirebaseUser = user;
    if (user && cachedAccessToken) {
      onAuthSuccess?.(user, cachedAccessToken);
      return;
    }

    if (!isSigningIn) {
      cachedAccessToken = null;
      if (redirectErrorMessage) {
        const message = redirectErrorMessage;
        redirectErrorMessage = null;
        onAuthError?.(message);
      }
      onAuthFailure?.();
    }
  };

  const unsubscribe = onAuthStateChanged(auth, (user: User | null) => {
    currentFirebaseUser = user;
    if (!redirectSettled) return;
    emitState(user);
  });

  void ensureRedirectResultChecked().then(() => {
    if (!active) return;
    emitState(currentFirebaseUser ?? auth.currentUser);
  });

  return () => {
    active = false;
    unsubscribe();
  };
};

export const googleSignIn = async (): Promise<void> => {
  isSigningIn = true;
  redirectErrorMessage = null;
  try {
    await signInWithRedirect(auth, provider);
  } catch (err) {
    isSigningIn = false;
    throw new Error(formatAuthError(err));
  }
};

export const clearAccessToken = () => {
  cachedAccessToken = null;
};

export const getAccessToken = (): string | null => cachedAccessToken;
export const getCurrentUser = (): User | null => currentFirebaseUser;

export const logout = async () => {
  isSigningIn = false;
  redirectErrorMessage = null;
  cachedAccessToken = null;
  currentFirebaseUser = null;
  await auth.signOut();
};
