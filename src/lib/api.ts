import { getAccessToken, getCurrentUser } from './auth';
import type { BrandSettings } from '../shared/branding';
import type {
  AuthUserProfile,
  ConflictPayload,
  SheetTabName,
  VtiDatabase,
} from '../shared/types';

export class ApiError extends Error {
  status: number;
  code?: string;
  conflict?: ConflictPayload;
  constructor(message: string, status: number, code?: string, conflict?: ConflictPayload) {
    super(message);
    this.status = status;
    this.code = code;
    this.conflict = conflict;
  }
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const user = getCurrentUser();
  if (!token) {
    throw new ApiError('Your Google session expired. Please sign in again.', 401);
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (user?.email) headers['x-vti-user-email'] = user.email;
  if (user?.displayName) headers['x-vti-user-name'] = user.displayName;

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { error: text || `Request failed (${res.status})` };
  }

  if (!res.ok) {
    throw new ApiError(
      String(json.error || `Request failed (${res.status})`),
      res.status,
      json.code ? String(json.code) : undefined,
      json.conflict as ConflictPayload | undefined
    );
  }
  return json as T;
}

export interface SheetsAllResponse {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  revisionHash: string;
  changed: boolean;
  data: VtiDatabase;
  userProfile: AuthUserProfile;
}

export const api = {
  fetchAll(detectExternal = false): Promise<SheetsAllResponse> {
    return apiFetch<SheetsAllResponse>(
      `/api/sheets/all${detectExternal ? '?detectExternal=1' : ''}`
    );
  },

  connectSpreadsheet(spreadsheetId: string): Promise<{
    spreadsheetId: string;
    spreadsheetTitle: string;
    spreadsheetUrl: string;
    data: VtiDatabase;
    revisionHash: string;
  }> {
    return apiFetch('/api/config/connect', {
      method: 'POST',
      body: JSON.stringify({ spreadsheetId }),
    });
  },

  createSpreadsheet(title: string, importInitialData: boolean): Promise<{
    spreadsheetId: string;
    spreadsheetTitle: string;
    spreadsheetUrl: string;
    data: VtiDatabase;
    revisionHash: string;
  }> {
    return apiFetch('/api/config/create', {
      method: 'POST',
      body: JSON.stringify({ title, importInitialData }),
    });
  },

  importWorkbook(): Promise<{
    data: VtiDatabase;
    revisionHash: string;
    spreadsheetTitle: string;
    spreadsheetUrl: string;
  }> {
    return apiFetch('/api/config/import-workbook', { method: 'POST' });
  },

  createRecord<T = Record<string, unknown>>(
    tab: SheetTabName,
    record: Record<string, unknown>
  ): Promise<{ record: T }> {
    return apiFetch<{ record: T }>(`/api/sheets/${tab}`, {
      method: 'POST',
      body: JSON.stringify(record),
    });
  },

  updateRecord<T = Record<string, unknown>>(
    tab: SheetTabName,
    id: string,
    changes: Record<string, unknown>,
    expectedVersion?: number,
    forceOverwrite = false
  ): Promise<{ record: T }> {
    return apiFetch<{ record: T }>(`/api/sheets/${tab}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ changes, expectedVersion, forceOverwrite }),
    });
  },

  deleteRecord(tab: SheetTabName, id: string): Promise<{ deleted: boolean; id: string }> {
    return apiFetch<{ deleted: boolean; id: string }>(
      `/api/sheets/${tab}/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
  },

  async getBranding(): Promise<{ branding: BrandSettings }> {
    const res = await fetch('/api/branding');
    if (!res.ok) throw new Error('Failed to load branding settings');
    return (await res.json()) as { branding: BrandSettings };
  },

  updateBranding(changes: Partial<BrandSettings>): Promise<{ branding: BrandSettings }> {
    return apiFetch<{ branding: BrandSettings }>('/api/branding', {
      method: 'PUT',
      body: JSON.stringify(changes),
    });
  },

  getEnvStatus(): Promise<EnvStatusResponse> {
    return apiFetch<EnvStatusResponse>('/api/admin/env');
  },

  async getTenderStatus(): Promise<TenderStatusResponse> {
    const res = await fetch('/api/tenders/status');
    if (!res.ok) throw new Error('Failed to load tender refresh status');
    return (await res.json()) as TenderStatusResponse;
  },

  refreshTenders(): Promise<TenderStatusResponse> {
    return apiFetch<TenderStatusResponse>('/api/tenders/refresh', {
      method: 'POST',
    });
  },
};

export interface EnvVariableInfo {
  key: string;
  value: string;
  status: 'Set' | 'Config' | 'Default' | 'Unset' | 'Missing';
  source: string;
  secret: boolean;
  requiredOnVercel: boolean;
  description: string;
}

export interface EnvStatusResponse {
  runtime: 'vercel' | 'node';
  checkedAt: string;
  variables: EnvVariableInfo[];
}

export interface TenderStatusResponse {
  lastRefresh: {
    at: string;
    source: 'startup' | 'manual' | 'midnight_cron';
    note: string;
  };
  nextScheduledIst: string;
  nextScheduledUtcIso: string;
  cronExpression: string;
  totalCount: number;
  gemCount: number;
  eprocureCount: number;
  activeCount: number;
  closingSoonCount: number;
  authMode: string;
}

