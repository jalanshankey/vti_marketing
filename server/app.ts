import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_SHEET_TABS,
  SHEET_SCHEMAS,
  generateNextId,
} from '../src/shared/sheetSchema.js';
import { buildInitialVtiDatabase } from '../src/shared/initialVtiData.js';
import {
  WATER_DIVISION_TENDERS,
  buildDaysRemaining,
} from '../src/shared/waterDivisionTenders.js';
import {
  DEFAULT_BRANDING,
  isValidHexColor,
  isValidLogoUrl,
  sanitizeBrandingInput,
  type BrandSettings,
} from '../src/shared/branding.js';
import {
  ROLE_PERMISSIONS,
  type SheetTabName,
  type UserAccessRecord,
  type UserRole,
} from '../src/shared/types.js';
import {
  SheetsApiError,
  appendSheetRow,
  createVtiMasterSpreadsheet,
  deleteSheetRow,
  ensureMissingTabs,
  extractSpreadsheetId,
  getSpreadsheetMeta,
  populateTabWithRows,
  readAllTabs,
  readTabRowsWithRowNumbers,
  updateSheetRow,
} from './sheetsClient.js';

const CONFIG_FILE = path.resolve(process.cwd(), '.vti-config.json');
const FALLBACK_ADMIN_EMAIL = 'jalan.shankey@gmail.com';
const isValidEmailAddress = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
const rawConfiguredAdminEmail = (process.env.VTI_ADMIN_EMAIL || '').trim().toLowerCase();
const DEFAULT_ADMIN_EMAIL = isValidEmailAddress(rawConfiguredAdminEmail)
  ? rawConfiguredAdminEmail
  : FALLBACK_ADMIN_EMAIL;
const DEFAULT_VIEWER_EMAILS = new Set(['valvetech2810@gmail.com']);

interface PersistedConfig {
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  branding: BrandSettings;
  updatedAt: string;
}

function loadConfig(): PersistedConfig {
  const envSheetId = extractSpreadsheetId(process.env.GOOGLE_SPREADSHEET_ID || '');
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(
        fs.readFileSync(CONFIG_FILE, 'utf8')
      ) as Partial<PersistedConfig>;
      const fileSheetId = extractSpreadsheetId(parsed.spreadsheetId || '');
      return {
        spreadsheetId: fileSheetId || envSheetId || null,
        spreadsheetTitle: parsed.spreadsheetTitle || null,
        spreadsheetUrl: parsed.spreadsheetUrl || null,
        branding: sanitizeBrandingInput(parsed.branding || DEFAULT_BRANDING),
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt or inaccessible config file
  }
  return {
    spreadsheetId: envSheetId || null,
    spreadsheetTitle: null,
    spreadsheetUrl: null,
    branding: { ...DEFAULT_BRANDING },
    updatedAt: new Date().toISOString(),
  };
}

let appConfig: PersistedConfig = loadConfig();
let lastKnownRevisionHash: string | null = null;

function saveConfig(cfg: PersistedConfig) {
  appConfig = cfg;
  // Vercel serverless filesystem is read-only/ephemeral; skip disk writes there
  if (process.env.VERCEL) return;
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch {
    // non-fatal if filesystem is read-only
  }
}

// Short-lived in-memory cache of verified Google access tokens -> profile
const tokenCache = new Map<
  string,
  { email: string; name: string; expiresAt: number }
>();

interface VerifiedCaller {
  accessToken: string;
  email: string;
  displayName: string;
}

async function verifyGoogleToken(req: express.Request): Promise<VerifiedCaller> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new SheetsApiError('Missing Google access token. Please sign in again.', 401);
  }
  const accessToken = authHeader.slice(7).trim();
  if (!accessToken) {
    throw new SheetsApiError('Empty Google access token.', 401);
  }
  const key = crypto.createHash('sha256').update(accessToken).digest('hex');
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return { accessToken, email: cached.email, displayName: cached.name };
  }

  const infoRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
  );
  if (!infoRes.ok) {
    throw new SheetsApiError('Google session expired or invalid. Please sign in again.', 401);
  }
  const info = (await infoRes.json()) as {
    email?: string;
    expires_in?: string;
    error_description?: string;
  };
  let email = (info.email || '').trim().toLowerCase();
  let name = email ? email.split('@')[0] : 'VTI User';

  if (!email) {
    const uRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (uRes.ok) {
      const u = (await uRes.json()) as { email?: string; name?: string };
      email = (u.email || '').trim().toLowerCase();
      name = u.name || name;
    }
  } else {
    const uRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }).catch(() => null);
    if (uRes && uRes.ok) {
      const u = (await uRes.json()) as { name?: string };
      if (u.name) name = u.name;
    }
  }

  if (!email) {
    const headerEmail = String(req.headers['x-vti-user-email'] || '').trim().toLowerCase();
    const headerName = String(req.headers['x-vti-user-name'] || '').trim();
    if (!headerEmail) {
      throw new SheetsApiError('Unable to verify user identity from Google token.', 401);
    }
    email = headerEmail;
    name = headerName || headerEmail.split('@')[0];
  }

  tokenCache.set(key, {
    email,
    name,
    expiresAt: Date.now() + 60_000,
  });
  return { accessToken, email, displayName: name };
}

function normalizeRole(raw: unknown): UserRole {
  const val = String(raw ?? '').trim().toLowerCase();
  if (val === 'administrator' || val === 'admin') return 'Administrator';
  if (val === 'management' || val === 'manager_readonly') return 'Management';
  if (val === 'sales manager') return 'Sales Manager';
  if (val === 'sales engineer') return 'Sales Engineer';
  return 'Viewer';
}

function isUserActive(raw: unknown): boolean {
  const val = String(raw ?? '').trim().toUpperCase();
  return val !== 'N' && val !== 'NO' && val !== 'FALSE' && val !== '0';
}

function resolveUserRole(
  email: string,
  users: UserAccessRecord[]
): { role: UserRole; territories: string; displayName?: string } {
  const norm = (email || '').trim().toLowerCase();
  const matched = users.find((u) => (u.email || '').trim().toLowerCase() === norm);

  // Protect the configured bootstrap Administrator from accidental sheet edits or lockout
  if (norm && norm === DEFAULT_ADMIN_EMAIL) {
    return {
      role: 'Administrator',
      territories: matched?.territories?.trim() || 'Pan-India',
      displayName: matched?.displayName?.trim() || undefined,
    };
  }

  if (matched && isUserActive(matched.active)) {
    return {
      role: normalizeRole(matched.role),
      territories: matched.territories?.trim() || 'Pan-India',
      displayName: matched.displayName?.trim() || undefined,
    };
  }

  if (users.length === 0) {
    return { role: 'Administrator', territories: 'Pan-India' };
  }
  if (!matched && norm && DEFAULT_VIEWER_EMAILS.has(norm)) {
    return { role: 'Viewer', territories: 'Pan-India', displayName: 'Valve Tech Viewer' };
  }
  return { role: 'Viewer', territories: 'Assigned' };
}

function isValidTab(tab: string): tab is SheetTabName {
  return (ALL_SHEET_TABS as string[]).includes(tab);
}

async function writeAudit(
  spreadsheetId: string,
  accessToken: string,
  caller: VerifiedCaller,
  role: UserRole,
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'CONFIG' | 'SHEET_SYNC',
  module: string,
  recordId: string,
  summary: string
) {
  try {
    const now = new Date().toISOString();
    const id = `AUD-${Date.now().toString().slice(-6)}`;
    await appendSheetRow(
      spreadsheetId,
      'Audit_Log',
      {
        id,
        timestamp: now,
        actorEmail: caller.email,
        actorName: caller.displayName,
        actorRole: role,
        action,
        module,
        recordId,
        summary,
        createdAt: now,
        createdBy: caller.displayName,
        updatedAt: now,
        updatedBy: caller.displayName,
        version: 1,
      },
      accessToken
    );
  } catch {
    // Non-fatal if Audit_Log write fails
  }
}

function buildEmptySeedWithAdmin(adminEmail: string, adminName: string) {
  const base = buildInitialVtiDatabase(adminEmail, adminName);
  return {
    ...base,
    Dealers: [],
    Prospects: [],
    Projects: [],
    Strategic_Accounts: [],
    Audit_Log: [],
  };
}

export interface CreateApiAppOptions {
  broadcast?: (event: string, payload: unknown) => void;
}

export function createApiApp(options: CreateApiAppOptions = {}) {
  const broadcast = options.broadcast || (() => {});
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      spreadsheetConfigured: Boolean(appConfig.spreadsheetId),
      time: new Date().toISOString(),
    });
  });

  app.get('/api/branding', (_req, res) => {
    res.json({ branding: appConfig.branding });
  });

  app.put('/api/branding', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);

      if (appConfig.spreadsheetId) {
        try {
          const usersRows = await readTabRowsWithRowNumbers(
            appConfig.spreadsheetId,
            'Users',
            caller.accessToken
          );
          const roleInfo = resolveUserRole(
            caller.email,
            usersRows.map((x) => x.record as unknown as UserAccessRecord)
          );
          if (!ROLE_PERMISSIONS[roleInfo.role].canEditConfig) {
            res.status(403).json({
              error: 'Only Administrators can modify app branding, logo, or theme colors.',
            });
            return;
          }
        } catch (err) {
          if (err instanceof SheetsApiError && err.status === 401) throw err;
          if (caller.email.toLowerCase() !== DEFAULT_ADMIN_EMAIL) {
            res.status(403).json({
              error: 'Only Administrators can modify app branding, logo, or theme colors.',
            });
            return;
          }
        }
      } else if (caller.email.toLowerCase() !== DEFAULT_ADMIN_EMAIL) {
        res.status(403).json({
          error: 'Only Administrators can modify app branding, logo, or theme colors.',
        });
        return;
      }

      const body = (req.body || {}) as Partial<BrandSettings>;
      if (body.logoUrl !== undefined && !isValidLogoUrl(body.logoUrl)) {
        res.status(400).json({
          error:
            'Logo must be a valid https:// URL, /assets/ path, or PNG/JPEG/WebP/GIF image under 2 MB.',
        });
        return;
      }
      for (const colorKey of [
        'primaryColor',
        'secondaryColor',
        'accentColor',
        'accentStrongColor',
        'canvasColor',
        'surfaceColor',
      ] as const) {
        if (body[colorKey] !== undefined && !isValidHexColor(body[colorKey])) {
          res.status(400).json({ error: `Invalid hex color for ${colorKey}.` });
          return;
        }
      }

      const nextBranding: BrandSettings = {
        ...sanitizeBrandingInput({ ...appConfig.branding, ...body }),
        updatedAt: new Date().toISOString(),
        updatedBy: caller.displayName,
      };

      saveConfig({
        ...appConfig,
        branding: nextBranding,
        updatedAt: new Date().toISOString(),
      });

      if (appConfig.spreadsheetId) {
        await writeAudit(
          appConfig.spreadsheetId,
          caller.accessToken,
          caller,
          'Administrator',
          'CONFIG',
          'Branding',
          'THEME',
          `Updated app logo & theme colors (${nextBranding.primaryColor} / ${nextBranding.accentColor})`
        );
      }

      broadcast('branding:updated', { branding: nextBranding });
      res.json({ branding: nextBranding });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.get('/api/config', async (req, res) => {
    try {
      await verifyGoogleToken(req);
      res.json({
        spreadsheetId: appConfig.spreadsheetId,
        spreadsheetTitle: appConfig.spreadsheetTitle,
        spreadsheetUrl: appConfig.spreadsheetUrl,
        updatedAt: appConfig.updatedAt,
      });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  // Administrator-only allowlisted environment variable viewer (secrets are strictly masked)
  app.get('/api/admin/env', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);

      let isAdmin = caller.email.toLowerCase() === DEFAULT_ADMIN_EMAIL;
      if (appConfig.spreadsheetId) {
        try {
          const usersRows = await readTabRowsWithRowNumbers(
            appConfig.spreadsheetId,
            'Users',
            caller.accessToken
          );
          const roleInfo = resolveUserRole(
            caller.email,
            usersRows.map((x) => x.record as unknown as UserAccessRecord)
          );
          isAdmin = ROLE_PERMISSIONS[roleInfo.role].canEditConfig;
        } catch (err) {
          if (err instanceof SheetsApiError && err.status === 401) throw err;
          isAdmin = caller.email.toLowerCase() === DEFAULT_ADMIN_EMAIL;
        }
      }

      if (!isAdmin) {
        res.status(403).json({
          error: 'Only Administrators are permitted to view environment variables.',
        });
        return;
      }

      const rawSheetEnv = (process.env.GOOGLE_SPREADSHEET_ID || '').trim();
      const extractedEnvSheetId = extractSpreadsheetId(rawSheetEnv);
      const rawAdminEmail = (process.env.VTI_ADMIN_EMAIL || '').trim();
      const rawNodeEnv = (process.env.NODE_ENV || '').trim();
      const rawAppUrl = (process.env.APP_URL || '').trim();
      const rawPort = (process.env.PORT || '').trim();
      const rawVercel = (process.env.VERCEL || '').trim();
      const rawVercelEnv = (process.env.VERCEL_ENV || '').trim();
      const rawVercelUrl = (process.env.VERCEL_URL || '').trim();
      const hasGeminiKey = Boolean((process.env.GEMINI_API_KEY || '').trim());

      const variables = [
        {
          key: 'GOOGLE_SPREADSHEET_ID',
          value: extractedEnvSheetId || appConfig.spreadsheetId || '',
          status: extractedEnvSheetId
            ? 'Set'
            : rawSheetEnv
              ? 'Missing'
              : appConfig.spreadsheetId
                ? 'Config'
                : 'Missing',
          source: extractedEnvSheetId
            ? extractedEnvSheetId !== rawSheetEnv
              ? 'process.env (extracted from URL)'
              : 'process.env'
            : rawSheetEnv
              ? 'Invalid env value (ignored)'
              : appConfig.spreadsheetId
                ? '.vti-config.json'
                : 'Not configured',
          secret: false,
          requiredOnVercel: true,
          description:
            'Default Master Google Spreadsheet ID. Required as a Vercel Environment Variable because serverless disks are ephemeral.',
        },
        {
          key: 'VTI_ADMIN_EMAIL',
          value: isValidEmailAddress(rawAdminEmail.toLowerCase())
            ? rawAdminEmail
            : DEFAULT_ADMIN_EMAIL,
          status: !rawAdminEmail
            ? 'Default'
            : isValidEmailAddress(rawAdminEmail.toLowerCase())
              ? 'Set'
              : 'Missing',
          source: !rawAdminEmail
            ? 'Built-in fallback'
            : isValidEmailAddress(rawAdminEmail.toLowerCase())
              ? 'process.env'
              : 'Invalid env value (fallback active)',
          secret: false,
          requiredOnVercel: true,
          description:
            'Initial Administrator Google email used to bootstrap full permissions before or alongside the Users sheet tab.',
        },
        {
          key: 'NODE_ENV',
          value: rawNodeEnv || 'development',
          status: rawNodeEnv ? 'Set' : 'Default',
          source: rawNodeEnv ? 'process.env' : 'Runtime default',
          secret: false,
          requiredOnVercel: true,
          description:
            'Controls production static serving vs. development mode (set to "production" on Vercel and Node hosts).',
        },
        {
          key: 'APP_URL',
          value: rawAppUrl || '',
          status: rawAppUrl ? 'Set' : 'Unset',
          source: rawAppUrl ? 'process.env' : 'Optional',
          secret: false,
          requiredOnVercel: false,
          description:
            'Public base URL where the app is hosted (for example, https://your-app.vercel.app).',
        },
        {
          key: 'PORT',
          value: rawPort || '3000',
          status: rawPort ? 'Set' : 'Default',
          source: rawPort ? 'process.env' : 'Built-in default',
          secret: false,
          requiredOnVercel: false,
          description: 'HTTP port for Node.js / Cloud Run servers (ignored by Vercel serverless).',
        },
        {
          key: 'VERCEL',
          value: rawVercel || '',
          status: rawVercel ? 'Set' : 'Unset',
          source: rawVercel ? 'Vercel runtime' : 'Not running on Vercel',
          secret: false,
          requiredOnVercel: false,
          description: 'Automatically injected by Vercel to enable serverless read-only config behavior.',
        },
        {
          key: 'VERCEL_ENV',
          value: rawVercelEnv || '',
          status: rawVercelEnv ? 'Set' : 'Unset',
          source: rawVercelEnv ? 'Vercel runtime' : 'Not running on Vercel',
          secret: false,
          requiredOnVercel: false,
          description: 'Deployment stage injected by Vercel (production, preview, or development).',
        },
        {
          key: 'VERCEL_URL',
          value: rawVercelUrl || '',
          status: rawVercelUrl ? 'Set' : 'Unset',
          source: rawVercelUrl ? 'Vercel runtime' : 'Not running on Vercel',
          secret: false,
          requiredOnVercel: false,
          description: 'Automatically assigned deployment hostname on Vercel.',
        },
        {
          key: 'GEMINI_API_KEY',
          value: hasGeminiKey ? '••••••••••••' : '',
          status: hasGeminiKey ? 'Set' : 'Unset',
          source: hasGeminiKey ? 'Server secret (masked)' : 'Optional / Not set',
          secret: true,
          requiredOnVercel: false,
          description:
            'Optional server-side API key. Raw secret values are never exposed to the browser.',
        },
      ];

      res.json({
        runtime: rawVercel ? 'vercel' : 'node',
        checkedAt: new Date().toISOString(),
        variables,
      });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/config/connect', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);
      const rawId = String(req.body?.spreadsheetId || '');
      const spreadsheetId = extractSpreadsheetId(rawId);
      if (!spreadsheetId) {
        res.status(400).json({ error: 'Invalid Google Spreadsheet ID or URL.' });
        return;
      }

      const meta = await ensureMissingTabs(spreadsheetId, caller.accessToken);
      saveConfig({
        ...appConfig,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        updatedAt: new Date().toISOString(),
      });

      await writeAudit(
        meta.spreadsheetId,
        caller.accessToken,
        caller,
        'Administrator',
        'CONFIG',
        'Settings',
        meta.spreadsheetId,
        `Connected Google Spreadsheet "${meta.title}"`
      );

      const snapshot = await readAllTabs(meta.spreadsheetId, caller.accessToken);
      lastKnownRevisionHash = snapshot.revisionHash;
      broadcast('config:updated', {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
      });

      res.json({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        data: snapshot.data,
        revisionHash: snapshot.revisionHash,
      });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/config/create', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);
      const title = String(
        req.body?.title || 'VTI – India Market Development & Dealership MIS'
      ).trim();
      const importInitialData = Boolean(req.body?.importInitialData);

      const seedData = importInitialData
        ? buildInitialVtiDatabase(caller.email, caller.displayName)
        : buildEmptySeedWithAdmin(caller.email, caller.displayName);

      const meta = await createVtiMasterSpreadsheet(title, caller.accessToken, seedData);
      saveConfig({
        ...appConfig,
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        updatedAt: new Date().toISOString(),
      });

      const snapshot = await readAllTabs(meta.spreadsheetId, caller.accessToken);
      lastKnownRevisionHash = snapshot.revisionHash;
      broadcast('config:updated', {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
      });

      res.status(201).json({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        data: snapshot.data,
        revisionHash: snapshot.revisionHash,
      });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/config/import-workbook', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);
      if (!appConfig.spreadsheetId) {
        res.status(400).json({ error: 'No Google Spreadsheet connected.' });
        return;
      }
      const existing = await readAllTabs(appConfig.spreadsheetId, caller.accessToken);
      const roleInfo = resolveUserRole(caller.email, existing.data.Users);
      if (!ROLE_PERMISSIONS[roleInfo.role].canEditConfig) {
        res
          .status(403)
          .json({ error: 'Only Administrators can import initial workbook data.' });
        return;
      }

      const seed = buildInitialVtiDatabase(caller.email, caller.displayName);
      const targetTabs: SheetTabName[] = [
        'Dealers',
        'Prospects',
        'Projects',
        'Strategic_Accounts',
        'Master_Data',
        'Assumptions',
      ];
      for (const tab of targetTabs) {
        if (existing.data[tab].length === 0) {
          await populateTabWithRows(
            appConfig.spreadsheetId,
            tab,
            seed[tab] as unknown as Record<string, unknown>[],
            caller.accessToken
          );
        }
      }
      if (existing.data.Users.length === 0) {
        await populateTabWithRows(
          appConfig.spreadsheetId,
          'Users',
          seed.Users as unknown as Record<string, unknown>[],
          caller.accessToken
        );
      }

      await writeAudit(
        appConfig.spreadsheetId,
        caller.accessToken,
        caller,
        roleInfo.role,
        'IMPORT',
        'ALL',
        'WORKBOOK',
        'Imported initial VTI MIS workbook records into empty spreadsheet tabs.'
      );

      const snapshot = await readAllTabs(appConfig.spreadsheetId, caller.accessToken);
      lastKnownRevisionHash = snapshot.revisionHash;
      broadcast('sheet:synced', { revisionHash: snapshot.revisionHash, source: 'import' });

      res.json({
        data: snapshot.data,
        revisionHash: snapshot.revisionHash,
        spreadsheetTitle: snapshot.meta.title,
        spreadsheetUrl: snapshot.meta.spreadsheetUrl,
      });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.get('/api/sheets/all', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);
      if (!appConfig.spreadsheetId) {
        res
          .status(404)
          .json({ error: 'No Google Spreadsheet connected yet.', code: 'NO_SHEET' });
        return;
      }

      const snapshot = await readAllTabs(appConfig.spreadsheetId, caller.accessToken);
      const roleInfo = resolveUserRole(caller.email, snapshot.data.Users);

      const prevHash = lastKnownRevisionHash;
      lastKnownRevisionHash = snapshot.revisionHash;
      if (prevHash && prevHash !== snapshot.revisionHash && req.query.detectExternal === '1') {
        broadcast('sheet:synced', {
          revisionHash: snapshot.revisionHash,
          source: 'external_sheet_edit',
        });
      }

      res.json({
        spreadsheetId: snapshot.meta.spreadsheetId,
        spreadsheetTitle: snapshot.meta.title,
        spreadsheetUrl: snapshot.meta.spreadsheetUrl,
        revisionHash: snapshot.revisionHash,
        changed: prevHash !== snapshot.revisionHash,
        data: snapshot.data,
        userProfile: {
          email: caller.email,
          displayName: roleInfo.displayName || caller.displayName,
          role: roleInfo.role,
          territories: roleInfo.territories,
        },
      });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.post('/api/sheets/:tab', async (req, res) => {
    try {
      const tab = req.params.tab;
      if (!isValidTab(tab)) {
        res.status(400).json({ error: `Invalid module tab: ${tab}` });
        return;
      }
      const caller = await verifyGoogleToken(req);
      if (!appConfig.spreadsheetId) {
        res.status(400).json({ error: 'No Google Spreadsheet connected.' });
        return;
      }

      const usersRows = await readTabRowsWithRowNumbers(
        appConfig.spreadsheetId,
        'Users',
        caller.accessToken
      );
      const roleInfo = resolveUserRole(
        caller.email,
        usersRows.map((x) => x.record as unknown as UserAccessRecord)
      );
      const perms = ROLE_PERMISSIONS[roleInfo.role];
      if (tab === 'Users' && !perms.canEditUsers) {
        res.status(403).json({ error: 'Only Administrators can manage authorized users.' });
        return;
      }
      if ((tab === 'Master_Data' || tab === 'Assumptions') && !perms.canManageAdmin) {
        res
          .status(403)
          .json({ error: 'Only Administrators can modify master data or assumptions.' });
        return;
      }
      if (!perms.canCreate) {
        res.status(403).json({
          error: `Role "${roleInfo.role}" has read-only access and cannot create records.`,
        });
        return;
      }

      const existingRows = await readTabRowsWithRowNumbers(
        appConfig.spreadsheetId,
        tab,
        caller.accessToken
      );
      const existingIds = existingRows.map((r) => String(r.record.id || ''));
      const schema = SHEET_SCHEMAS[tab];
      const body = (req.body || {}) as Record<string, unknown>;

      for (const reqCol of schema.requiredColumns) {
        const val = body[reqCol];
        if (val === undefined || val === null || String(val).trim() === '') {
          res.status(400).json({ error: `Required field "${reqCol}" is missing.` });
          return;
        }
      }

      const now = new Date().toISOString();
      const id =
        body.id && String(body.id).trim() && !existingIds.includes(String(body.id).trim())
          ? String(body.id).trim()
          : generateNextId(tab, existingIds);

      const newRecord: Record<string, unknown> = {
        ...body,
        id,
        createdAt: now,
        createdBy: roleInfo.displayName || caller.displayName,
        updatedAt: now,
        updatedBy: roleInfo.displayName || caller.displayName,
        version: 1,
      };

      for (const nc of schema.numericColumns) {
        if (nc === 'version') continue;
        const v = newRecord[nc];
        if (v === '' || v === null || v === undefined) {
          newRecord[nc] = null;
        } else {
          const parsed = Number(String(v).replace(/,/g, ''));
          newRecord[nc] = Number.isFinite(parsed) ? parsed : null;
        }
      }

      await appendSheetRow(appConfig.spreadsheetId, tab, newRecord, caller.accessToken);
      if (tab !== 'Audit_Log') {
        await writeAudit(
          appConfig.spreadsheetId,
          caller.accessToken,
          caller,
          roleInfo.role,
          'CREATE',
          tab,
          id,
          `Created ${tab} record ${id}`
        );
      }

      broadcast('record:created', { tab, record: newRecord, actor: caller.displayName });
      res.status(201).json({ record: newRecord });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.put('/api/sheets/:tab/:id', async (req, res) => {
    try {
      const tab = req.params.tab;
      const id = decodeURIComponent(req.params.id);
      if (!isValidTab(tab)) {
        res.status(400).json({ error: `Invalid module tab: ${tab}` });
        return;
      }
      const caller = await verifyGoogleToken(req);
      if (!appConfig.spreadsheetId) {
        res.status(400).json({ error: 'No Google Spreadsheet connected.' });
        return;
      }

      const usersRows = await readTabRowsWithRowNumbers(
        appConfig.spreadsheetId,
        'Users',
        caller.accessToken
      );
      const roleInfo = resolveUserRole(
        caller.email,
        usersRows.map((x) => x.record as unknown as UserAccessRecord)
      );
      const perms = ROLE_PERMISSIONS[roleInfo.role];
      if (tab === 'Users' && !perms.canEditUsers) {
        res.status(403).json({ error: 'Only Administrators can modify authorized users.' });
        return;
      }
      if ((tab === 'Master_Data' || tab === 'Assumptions') && !perms.canManageAdmin) {
        res
          .status(403)
          .json({ error: 'Only Administrators can modify master data or assumptions.' });
        return;
      }
      if (!perms.canEdit) {
        res.status(403).json({ error: `Role "${roleInfo.role}" does not have edit permission.` });
        return;
      }

      const rows = await readTabRowsWithRowNumbers(
        appConfig.spreadsheetId,
        tab,
        caller.accessToken
      );
      const target = rows.find((r) => String(r.record.id) === id);
      if (!target) {
        res.status(404).json({
          error: `Record ${id} was not found in ${tab}. It may have been deleted.`,
        });
        return;
      }

      const body = (req.body || {}) as {
        changes?: Record<string, unknown>;
        expectedVersion?: number;
        forceOverwrite?: boolean;
      };
      const changes = body.changes || {};
      const expectedVersion = body.expectedVersion;
      const currentVersion = Number(target.record.version || 1);

      if (
        !body.forceOverwrite &&
        typeof expectedVersion === 'number' &&
        currentVersion !== expectedVersion
      ) {
        res.status(409).json({
          error: 'This record was modified by another user or directly in Google Sheets.',
          conflict: {
            tab,
            recordId: id,
            serverRecord: target.record,
            attemptedChanges: changes,
            message: `Expected version ${expectedVersion}, found version ${currentVersion} (last updated by ${target.record.updatedBy || 'Unknown'}).`,
          },
        });
        return;
      }

      const schema = SHEET_SCHEMAS[tab];
      const now = new Date().toISOString();
      const updatedRecord: Record<string, unknown> = {
        ...target.record,
        ...changes,
        id: target.record.id,
        createdAt: target.record.createdAt || now,
        createdBy: target.record.createdBy || caller.displayName,
        updatedAt: now,
        updatedBy: roleInfo.displayName || caller.displayName,
        version: currentVersion + 1,
      };

      for (const nc of schema.numericColumns) {
        if (nc === 'version') continue;
        const v = updatedRecord[nc];
        if (v === '' || v === null || v === undefined) {
          updatedRecord[nc] = null;
        } else {
          const parsed = Number(String(v).replace(/,/g, ''));
          updatedRecord[nc] = Number.isFinite(parsed) ? parsed : null;
        }
      }

      await updateSheetRow(
        appConfig.spreadsheetId,
        tab,
        target.rowNumber,
        updatedRecord,
        caller.accessToken
      );

      if (tab !== 'Audit_Log') {
        await writeAudit(
          appConfig.spreadsheetId,
          caller.accessToken,
          caller,
          roleInfo.role,
          'UPDATE',
          tab,
          id,
          `Updated ${tab} record ${id} (v${currentVersion + 1})`
        );
      }

      broadcast('record:updated', { tab, record: updatedRecord, actor: caller.displayName });
      res.json({ record: updatedRecord });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/sheets/:tab/:id', async (req, res) => {
    try {
      const tab = req.params.tab;
      const id = decodeURIComponent(req.params.id);
      if (!isValidTab(tab)) {
        res.status(400).json({ error: `Invalid module tab: ${tab}` });
        return;
      }
      const caller = await verifyGoogleToken(req);
      if (!appConfig.spreadsheetId) {
        res.status(400).json({ error: 'No Google Spreadsheet connected.' });
        return;
      }

      const usersRows = await readTabRowsWithRowNumbers(
        appConfig.spreadsheetId,
        'Users',
        caller.accessToken
      );
      const roleInfo = resolveUserRole(
        caller.email,
        usersRows.map((x) => x.record as unknown as UserAccessRecord)
      );
      if (!ROLE_PERMISSIONS[roleInfo.role].canDelete) {
        res.status(403).json({ error: 'Only Administrators are permitted to delete records.' });
        return;
      }

      const meta = await getSpreadsheetMeta(appConfig.spreadsheetId, caller.accessToken);
      const sheetId = meta.sheetMap[tab];
      if (typeof sheetId !== 'number') {
        res.status(404).json({ error: `Worksheet tab "${tab}" not found.` });
        return;
      }

      const rows = await readTabRowsWithRowNumbers(
        appConfig.spreadsheetId,
        tab,
        caller.accessToken
      );
      const target = rows.find((r) => String(r.record.id) === id);
      if (!target) {
        res.status(404).json({ error: `Record ${id} not found.` });
        return;
      }

      await deleteSheetRow(appConfig.spreadsheetId, sheetId, target.rowNumber, caller.accessToken);
      await writeAudit(
        appConfig.spreadsheetId,
        caller.accessToken,
        caller,
        roleInfo.role,
        'DELETE',
        tab,
        id,
        `Deleted ${tab} record ${id}`
      );

      broadcast('record:deleted', { tab, id, actor: caller.displayName });
      res.json({ deleted: true, id });
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  let lastTenderRefresh = {
    at: new Date().toISOString(),
    source: 'startup' as 'startup' | 'manual' | 'midnight_cron',
    note: `Dataset ready (${WATER_DIVISION_TENDERS.length} PDF tender rows loaded).`,
  };

  const getNextMidnightIstIso = (): string => {
    const now = new Date();
    const candidate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 18, 30, 0, 0)
    );
    if (candidate.getTime() <= now.getTime()) {
      candidate.setUTCDate(candidate.getUTCDate() + 1);
    }
    return candidate.toISOString();
  };

  const buildTenderStatusPayload = () => {
    let gemCount = 0;
    let eprocureCount = 0;
    let activeCount = 0;
    let closingSoonCount = 0;

    for (const item of WATER_DIVISION_TENDERS) {
      if (item.sourceType === 'GeM Bid') gemCount += 1;
      else eprocureCount += 1;
      const days = buildDaysRemaining(item.closesDateIso);
      if (days >= 0) {
        activeCount += 1;
        if (days <= 7) closingSoonCount += 1;
      }
    }

    return {
      lastRefresh: lastTenderRefresh,
      nextScheduledIst: '12:00 AM IST daily',
      nextScheduledUtcIso: getNextMidnightIstIso(),
      cronExpression: '30 18 * * *',
      totalCount: WATER_DIVISION_TENDERS.length,
      gemCount,
      eprocureCount,
      activeCount,
      closingSoonCount,
      authMode: 'Safe Portal Launchpad (no stored portal passwords)',
    };
  };

  app.get('/api/tenders/status', (_req, res) => {
    res.json(buildTenderStatusPayload());
  });

  app.post('/api/tenders/refresh', async (req, res) => {
    try {
      const caller = await verifyGoogleToken(req);
      lastTenderRefresh = {
        at: new Date().toISOString(),
        source: 'manual',
        note: `Refreshed countdowns & status manually by ${caller.displayName || caller.email}.`,
      };
      res.json(buildTenderStatusPayload());
    } catch (err) {
      const status = err instanceof SheetsApiError ? err.status : 401;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  app.get('/api/cron/tenders-refresh', (req, res) => {
    const cronSecret = process.env.CRON_SECRET?.trim();
    if (cronSecret) {
      const authHeader = req.headers.authorization || '';
      if (authHeader !== `Bearer ${cronSecret}`) {
        res.status(401).json({ error: 'Unauthorized cron request.' });
        return;
      }
    }
    lastTenderRefresh = {
      at: new Date().toISOString(),
      source: 'midnight_cron',
      note: 'Scheduled 12:00 AM IST daily refresh completed.',
    };
    res.json({ ok: true, ...buildTenderStatusPayload() });
  });

  return { app };
}
