import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from 'firebase/auth';
import { api, ApiError } from '../lib/api';
import {
  DEFAULT_BRANDING,
  applyBrandingToDocument,
  type BrandSettings,
} from '../shared/branding';
import {
  ROLE_PERMISSIONS,
  type AppRoute,
  type AuthUserProfile,
  type ConflictPayload,
  type OnlineUser,
  type SheetTabName,
  type SyncStatusInfo,
  type UserRole,
  type VtiDatabase,
} from '../shared/types';

export interface ToastItem {
  id: string;
  title: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface ConfirmState {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => Promise<void> | void;
}

const EMPTY_DB: VtiDatabase = {
  Dealers: [],
  Prospects: [],
  Projects: [],
  Strategic_Accounts: [],
  Contractor_Orders: [],
  Bid_Results: [],
  Travel_Plans: [],
  Visit_Reports: [],
  Activities: [],
  Master_Data: [],
  Assumptions: [],
  Users: [],
  Audit_Log: [],
};

interface MisContextValue {
  db: VtiDatabase;
  loading: boolean;
  needsSheetSetup: boolean;
  syncStatus: SyncStatusInfo;
  userProfile: AuthUserProfile;
  permissions: (typeof ROLE_PERMISSIONS)[UserRole];
  route: AppRoute;
  setRoute: (r: AppRoute) => void;
  globalSearchOpen: boolean;
  setGlobalSearchOpen: (open: boolean) => void;
  globalSearchQuery: string;
  setGlobalSearchQuery: (q: string) => void;
  syncNow: (silent?: boolean, detectExternal?: boolean) => Promise<void>;
  connectSpreadsheet: (idOrUrl: string) => Promise<void>;
  createSpreadsheet: (title: string, importInitialData: boolean) => Promise<void>;
  importWorkbook: () => Promise<void>;
  createRecord: (
    tab: SheetTabName,
    record: Record<string, unknown>,
    skipConfirm?: boolean
  ) => Promise<Record<string, unknown> | null>;
  updateRecord: (
    tab: SheetTabName,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion?: number,
    options?: { forceOverwrite?: boolean; skipConfirm?: boolean; label?: string }
  ) => Promise<Record<string, unknown> | null>;
  deleteRecord: (
    tab: SheetTabName,
    id: string,
    displayLabel?: string
  ) => Promise<boolean>;
  notify: (title: string, tone?: ToastItem['tone']) => void;
  requestConfirm: (state: ConfirmState) => void;
  confirmState: ConfirmState | null;
  clearConfirm: () => void;
  conflict: ConflictPayload | null;
  resolveConflictKeepServer: () => void;
  resolveConflictOverwrite: () => Promise<void>;
  getMasterList: (category: string, fallback?: string[]) => string[];
  toasts: ToastItem[];
  dismissToast: (id: string) => void;
  branding: BrandSettings;
  saveBranding: (next: Partial<BrandSettings>) => Promise<BrandSettings>;
}

const MisContext = createContext<MisContextValue | null>(null);

export const MisProvider: React.FC<{
  firebaseUser: User;
  onUnauthorized: () => void;
  initialBranding?: BrandSettings;
  onBrandingChange?: (b: BrandSettings) => void;
  children: React.ReactNode;
}> = ({ firebaseUser, onUnauthorized, initialBranding, onBrandingChange, children }) => {
  const [db, setDb] = useState<VtiDatabase>(EMPTY_DB);
  const [branding, setBranding] = useState<BrandSettings>(initialBranding || DEFAULT_BRANDING);
  const [loading, setLoading] = useState(true);
  const [needsSheetSetup, setNeedsSheetSetup] = useState(false);
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [conflict, setConflict] = useState<ConflictPayload | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [userProfile, setUserProfile] = useState<AuthUserProfile>({
    email: firebaseUser.email || '',
    displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'VTI User',
    photoURL: firebaseUser.photoURL,
    role: 'Viewer',
    territories: 'Pan-India',
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>({
    state: 'Updating',
    lastSyncedAt: null,
    spreadsheetId: null,
    spreadsheetTitle: null,
    spreadsheetUrl: null,
    revisionHash: null,
    error: null,
    onlineUsers: [],
  });

  const wsRef = useRef<WebSocket | null>(null);
  const revisionRef = useRef<string | null>(null);
  const syncInFlightRef = useRef(false);

  const notify = useCallback((title: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const syncNow = useCallback(
    async (silent = false, detectExternal = false) => {
      if (syncInFlightRef.current) return;
      if (!navigator.onLine) {
        setSyncStatus((s) => ({ ...s, state: 'Offline', error: 'No internet connection.' }));
        return;
      }
      syncInFlightRef.current = true;
      if (!silent) {
        setSyncStatus((s) => ({ ...s, state: 'Updating', error: null }));
      }
      try {
        const res = await api.fetchAll(detectExternal);
        const hashChanged = revisionRef.current && revisionRef.current !== res.revisionHash;
        revisionRef.current = res.revisionHash;
        setDb(res.data);
        setNeedsSheetSetup(false);
        setUserProfile((prev) => ({
          ...prev,
          email: res.userProfile.email,
          displayName: res.userProfile.displayName || prev.displayName,
          role: res.userProfile.role,
          territories: res.userProfile.territories,
        }));
        setSyncStatus((s) => ({
          ...s,
          state: 'Synced',
          lastSyncedAt: new Date().toISOString(),
          spreadsheetId: res.spreadsheetId,
          spreadsheetTitle: res.spreadsheetTitle,
          spreadsheetUrl: res.spreadsheetUrl,
          revisionHash: res.revisionHash,
          error: null,
        }));
        if (detectExternal && hashChanged) {
          notify('Synced live updates from Google Sheets', 'info');
        }
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 401) {
            onUnauthorized();
            return;
          }
          if (err.code === 'NO_SHEET' || err.status === 404) {
            setNeedsSheetSetup(true);
            setSyncStatus((s) => ({
              ...s,
              state: 'Disconnected',
              error: null,
            }));
            return;
          }
        }
        const msg = (err as Error).message || 'Sync failed';
        setSyncStatus((s) => ({ ...s, state: 'Error', error: msg }));
        if (!silent) notify(msg, 'error');
      } finally {
        syncInFlightRef.current = false;
        setLoading(false);
      }
    },
    [notify, onUnauthorized]
  );

  // Initial load from Google Sheets
  useEffect(() => {
    void syncNow(false, false);
  }, [syncNow]);

  // Network offline/online listeners
  useEffect(() => {
    const onOffline = () => setSyncStatus((s) => ({ ...s, state: 'Offline' }));
    const onOnline = () => void syncNow(true, true);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [syncNow]);

  // Real-time background Google Sheets polling (detects direct edits made in Sheets)
  useEffect(() => {
    if (needsSheetSetup) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNow(true, true);
      }
    }, 20000);
    return () => window.clearInterval(interval);
  }, [needsSheetSetup, syncNow]);

  // Real WebSocket connection for instant multi-user updates & presence (Node/Cloud Run).
  // Automatically falls back to the 20s polling sync above on serverless hosts (e.g. Vercel).
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | undefined;
    let consecutiveFailures = 0;
    let everOpened = false;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      let ws: WebSocket;
      try {
        ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      } catch {
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        everOpened = true;
        consecutiveFailures = 0;
        ws.send(
          JSON.stringify({
            type: 'register',
            email: userProfile.email || firebaseUser.email,
            displayName: userProfile.displayName || firebaseUser.displayName,
            role: userProfile.role,
          })
        );
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            event: string;
            payload: Record<string, unknown>;
          };
          if (msg.event === 'presence:update') {
            setSyncStatus((s) => ({
              ...s,
              onlineUsers: (msg.payload.onlineUsers as OnlineUser[]) || [],
            }));
          } else if (msg.event === 'record:created') {
            const tab = msg.payload.tab as SheetTabName;
            const rec = msg.payload.record as Record<string, unknown>;
            const actor = String(msg.payload.actor || 'Another user');
            if (tab && rec?.id) {
              setDb((prev) => {
                const list = prev[tab] as unknown as Record<string, unknown>[];
                if (list.some((item) => item.id === rec.id)) return prev;
                return { ...prev, [tab]: [...list, rec] };
              });
              if (actor !== userProfile.displayName && tab !== 'Audit_Log') {
                notify(`${actor} added ${String(rec.id)} in ${tab.replace(/_/g, ' ')}`, 'info');
              }
            }
          } else if (msg.event === 'record:updated') {
            const tab = msg.payload.tab as SheetTabName;
            const rec = msg.payload.record as Record<string, unknown>;
            const actor = String(msg.payload.actor || 'Another user');
            if (tab && rec?.id) {
              setDb((prev) => {
                const list = prev[tab] as unknown as Record<string, unknown>[];
                const idx = list.findIndex((item) => item.id === rec.id);
                if (idx === -1) return { ...prev, [tab]: [...list, rec] };
                const next = [...list];
                next[idx] = rec;
                return { ...prev, [tab]: next };
              });
              if (actor !== userProfile.displayName && tab !== 'Audit_Log') {
                notify(`${actor} updated ${String(rec.id)} in ${tab.replace(/_/g, ' ')}`, 'info');
              }
            }
          } else if (msg.event === 'record:deleted') {
            const tab = msg.payload.tab as SheetTabName;
            const id = String(msg.payload.id || '');
            const actor = String(msg.payload.actor || 'Another user');
            if (tab && id) {
              setDb((prev) => {
                const list = prev[tab] as unknown as Record<string, unknown>[];
                return { ...prev, [tab]: list.filter((item) => item.id !== id) };
              });
              if (actor !== userProfile.displayName) {
                notify(`${actor} deleted ${id} from ${tab.replace(/_/g, ' ')}`, 'info');
              }
            }
          } else if (msg.event === 'branding:updated') {
            const nextB = msg.payload.branding as BrandSettings | undefined;
            if (nextB) {
              setBranding(nextB);
              applyBrandingToDocument(nextB);
              onBrandingChange?.(nextB);
              notify('App branding & theme updated', 'info');
            }
          } else if (msg.event === 'sheet:synced' || msg.event === 'config:updated') {
            void syncNow(true, false);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (closed) return;
        consecutiveFailures += 1;
        // On serverless hosts (Vercel), /ws upgrades fail; stop retrying after 2 attempts
        if (!everOpened && consecutiveFailures >= 2) return;
        reconnectTimer = window.setTimeout(connect, 3000);
      };
    };

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [firebaseUser.email, firebaseUser.displayName, userProfile.role, userProfile.displayName, userProfile.email, notify, syncNow]);

  // Global search keyboard shortcut (Ctrl+K / Cmd+K)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const connectSpreadsheet = useCallback(
    async (idOrUrl: string) => {
      setSyncStatus((s) => ({ ...s, state: 'Updating', error: null }));
      const res = await api.connectSpreadsheet(idOrUrl);
      revisionRef.current = res.revisionHash;
      setDb(res.data);
      setNeedsSheetSetup(false);
      setSyncStatus((s) => ({
        ...s,
        state: 'Synced',
        lastSyncedAt: new Date().toISOString(),
        spreadsheetId: res.spreadsheetId,
        spreadsheetTitle: res.spreadsheetTitle,
        spreadsheetUrl: res.spreadsheetUrl,
        revisionHash: res.revisionHash,
        error: null,
      }));
      notify(`Connected to "${res.spreadsheetTitle}"`, 'success');
      await syncNow(true, false);
    },
    [notify, syncNow]
  );

  const createSpreadsheet = useCallback(
    async (title: string, importInitialData: boolean) => {
      setSyncStatus((s) => ({ ...s, state: 'Updating', error: null }));
      const res = await api.createSpreadsheet(title, importInitialData);
      revisionRef.current = res.revisionHash;
      setDb(res.data);
      setNeedsSheetSetup(false);
      setSyncStatus((s) => ({
        ...s,
        state: 'Synced',
        lastSyncedAt: new Date().toISOString(),
        spreadsheetId: res.spreadsheetId,
        spreadsheetTitle: res.spreadsheetTitle,
        spreadsheetUrl: res.spreadsheetUrl,
        revisionHash: res.revisionHash,
        error: null,
      }));
      notify(
        importInitialData
          ? `Created "${res.spreadsheetTitle}" and imported initial VTI MIS records`
          : `Created empty "${res.spreadsheetTitle}"`,
        'success'
      );
      await syncNow(true, false);
    },
    [notify, syncNow]
  );

  const importWorkbook = useCallback(async () => {
    setSyncStatus((s) => ({ ...s, state: 'Updating', error: null }));
    const res = await api.importWorkbook();
    revisionRef.current = res.revisionHash;
    setDb(res.data);
    setSyncStatus((s) => ({
      ...s,
      state: 'Synced',
      lastSyncedAt: new Date().toISOString(),
      spreadsheetTitle: res.spreadsheetTitle,
      spreadsheetUrl: res.spreadsheetUrl,
      revisionHash: res.revisionHash,
      error: null,
    }));
    notify('Imported VTI Market Development workbook records into Google Sheets', 'success');
  }, [notify]);

  const executeCreate = useCallback(
    async (tab: SheetTabName, record: Record<string, unknown>) => {
      setSyncStatus((s) => ({ ...s, state: 'Updating' }));
      try {
        const res = await api.createRecord<Record<string, unknown>>(tab, record);
        setDb((prev) => {
          const list = prev[tab] as unknown as Record<string, unknown>[];
          if (list.some((x) => x.id === res.record.id)) return prev;
          return { ...prev, [tab]: [...list, res.record] };
        });
        setSyncStatus((s) => ({ ...s, state: 'Synced', lastSyncedAt: new Date().toISOString() }));
        notify(`Saved ${String(res.record.id)} to ${tab.replace(/_/g, ' ')}`, 'success');
        return res.record;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return null;
        }
        const msg = (err as Error).message;
        setSyncStatus((s) => ({ ...s, state: 'Error', error: msg }));
        notify(msg, 'error');
        throw err;
      }
    },
    [notify, onUnauthorized]
  );

  const createRecord = useCallback(
    async (tab: SheetTabName, record: Record<string, unknown>, skipConfirm = false) => {
      if (skipConfirm) return executeCreate(tab, record);
      return new Promise<Record<string, unknown> | null>((resolve) => {
        setConfirmState({
          title: `Add record to ${tab.replace(/_/g, ' ')}?`,
          description: `This will append a new row directly to the "${tab}" worksheet tab in your connected Google Spreadsheet.`,
          confirmLabel: 'Add to Google Sheets',
          tone: 'primary',
          onConfirm: async () => {
            try {
              const out = await executeCreate(tab, record);
              resolve(out);
            } catch {
              resolve(null);
            }
          },
        });
      });
    },
    [executeCreate]
  );

  const executeUpdate = useCallback(
    async (
      tab: SheetTabName,
      id: string,
      changes: Record<string, unknown>,
      expectedVersion?: number,
      forceOverwrite = false
    ) => {
      setSyncStatus((s) => ({ ...s, state: 'Updating' }));
      try {
        const res = await api.updateRecord<Record<string, unknown>>(
          tab,
          id,
          changes,
          expectedVersion,
          forceOverwrite
        );
        setDb((prev) => {
          const list = prev[tab] as unknown as Record<string, unknown>[];
          return {
            ...prev,
            [tab]: list.map((x) => (x.id === id ? res.record : x)),
          };
        });
        setSyncStatus((s) => ({ ...s, state: 'Synced', lastSyncedAt: new Date().toISOString() }));
        notify(`Updated ${id} in Google Sheets`, 'success');
        return res.record;
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 401) {
            onUnauthorized();
            return null;
          }
          if (err.status === 409 && err.conflict) {
            setConflict(err.conflict);
            setSyncStatus((s) => ({ ...s, state: 'Synced' }));
            return null;
          }
        }
        const msg = (err as Error).message;
        setSyncStatus((s) => ({ ...s, state: 'Error', error: msg }));
        notify(msg, 'error');
        throw err;
      }
    },
    [notify, onUnauthorized]
  );

  const updateRecord = useCallback(
    async (
      tab: SheetTabName,
      id: string,
      changes: Record<string, unknown>,
      expectedVersion?: number,
      options?: { forceOverwrite?: boolean; skipConfirm?: boolean; label?: string }
    ) => {
      if (options?.skipConfirm) {
        return executeUpdate(tab, id, changes, expectedVersion, options?.forceOverwrite);
      }
      return new Promise<Record<string, unknown> | null>((resolve) => {
        setConfirmState({
          title: `Update ${options?.label || id}?`,
          description: `This will update row "${id}" in the "${tab}" Google Sheets tab and broadcast the change to all connected users.`,
          confirmLabel: 'Save changes',
          tone: 'primary',
          onConfirm: async () => {
            try {
              const out = await executeUpdate(
                tab,
                id,
                changes,
                expectedVersion,
                options?.forceOverwrite
              );
              resolve(out);
            } catch {
              resolve(null);
            }
          },
        });
      });
    },
    [executeUpdate]
  );

  const deleteRecord = useCallback(
    async (tab: SheetTabName, id: string, displayLabel?: string): Promise<boolean> => {
      return new Promise<boolean>((resolve) => {
        setConfirmState({
          title: `Delete ${displayLabel || id}?`,
          description: `This permanently deletes row "${id}" from the "${tab}" Google Sheets tab. This action cannot be undone.`,
          confirmLabel: 'Delete permanently',
          tone: 'danger',
          onConfirm: async () => {
            setSyncStatus((s) => ({ ...s, state: 'Updating' }));
            try {
              await api.deleteRecord(tab, id);
              setDb((prev) => {
                const list = prev[tab] as unknown as Record<string, unknown>[];
                return { ...prev, [tab]: list.filter((x) => x.id !== id) };
              });
              setSyncStatus((s) => ({
                ...s,
                state: 'Synced',
                lastSyncedAt: new Date().toISOString(),
              }));
              notify(`Deleted ${id} from ${tab.replace(/_/g, ' ')}`, 'success');
              resolve(true);
            } catch (err) {
              if (err instanceof ApiError && err.status === 401) {
                onUnauthorized();
                resolve(false);
                return;
              }
              const msg = (err as Error).message;
              setSyncStatus((s) => ({ ...s, state: 'Error', error: msg }));
              notify(msg, 'error');
              resolve(false);
            }
          },
        });
      });
    },
    [notify, onUnauthorized]
  );

  const resolveConflictKeepServer = useCallback(() => {
    if (!conflict) return;
    setDb((prev) => {
      const list = prev[conflict.tab] as unknown as Record<string, unknown>[];
      return {
        ...prev,
        [conflict.tab]: list.map((x) =>
          x.id === conflict.recordId ? conflict.serverRecord : x
        ),
      };
    });
    setConflict(null);
    notify('Kept latest Google Sheets version', 'info');
  }, [conflict, notify]);

  const resolveConflictOverwrite = useCallback(async () => {
    if (!conflict) return;
    const c = conflict;
    setConflict(null);
    await executeUpdate(
      c.tab,
      c.recordId,
      c.attemptedChanges as Record<string, unknown>,
      undefined,
      true
    );
  }, [conflict, executeUpdate]);

  const getMasterList = useCallback(
    (category: string, fallback: string[] = []) => {
      const rows = db.Master_Data.filter(
        (m) => m.category === category && m.active !== 'N' && m.value
      ).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
      return rows.length > 0 ? rows.map((r) => r.value) : fallback;
    },
    [db.Master_Data]
  );

  const saveBranding = useCallback(
    async (changes: Partial<BrandSettings>) => {
      const res = await api.updateBranding(changes);
      setBranding(res.branding);
      applyBrandingToDocument(res.branding);
      onBrandingChange?.(res.branding);
      notify('Logo and theme saved for all users', 'success');
      return res.branding;
    },
    [notify, onBrandingChange]
  );

  const permissions = useMemo(
    () => ROLE_PERMISSIONS[userProfile.role] || ROLE_PERMISSIONS.Viewer,
    [userProfile.role]
  );

  const value = useMemo<MisContextValue>(
    () => ({
      db,
      loading,
      needsSheetSetup,
      syncStatus,
      userProfile,
      permissions,
      route,
      setRoute,
      globalSearchOpen,
      setGlobalSearchOpen,
      globalSearchQuery,
      setGlobalSearchQuery,
      syncNow,
      connectSpreadsheet,
      createSpreadsheet,
      importWorkbook,
      createRecord,
      updateRecord,
      deleteRecord,
      notify,
      requestConfirm: setConfirmState,
      confirmState,
      clearConfirm: () => setConfirmState(null),
      conflict,
      resolveConflictKeepServer,
      resolveConflictOverwrite,
      getMasterList,
      toasts,
      dismissToast,
      branding,
      saveBranding,
    }),
    [
      db,
      loading,
      needsSheetSetup,
      syncStatus,
      userProfile,
      permissions,
      route,
      globalSearchOpen,
      globalSearchQuery,
      syncNow,
      connectSpreadsheet,
      createSpreadsheet,
      importWorkbook,
      createRecord,
      updateRecord,
      deleteRecord,
      notify,
      confirmState,
      conflict,
      resolveConflictKeepServer,
      resolveConflictOverwrite,
      getMasterList,
      toasts,
      dismissToast,
      branding,
      saveBranding,
    ]
  );

  return <MisContext.Provider value={value}>{children}</MisContext.Provider>;
};

export function useMis(): MisContextValue {
  const ctx = useContext(MisContext);
  if (!ctx) throw new Error('useMis must be used inside MisProvider');
  return ctx;
}
