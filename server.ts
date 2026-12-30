import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  ALL_SHEET_TABS,
  SHEET_SCHEMAS,
  generateNextId,
} from './src/shared/sheetSchema';
import { buildInitialVtiDatabase } from './src/shared/initialVtiData';
import {
  DEFAULT_BRANDING,
  isValidHexColor,
  isValidLogoUrl,
  sanitizeBrandingInput,
  type BrandSettings,
} from './src/shared/branding';
import {
  ROLE_PERMISSIONS,
  type OnlineUser,
  type SheetTabName,
  type UserAccessRecord,
  type UserRole,
} from './src/shared/types';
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
} from './server/sheetsClient';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const CONFIG_FILE = path.resolve(process.cwd(), '.vti-config.json');
const DEFAULT_ADMIN_EMAIL = (process.env.VTI_ADMIN_EMAIL || 'jalan.shankey@gmail.com').toLowerCase();

interface PersistedConfig {
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  branding: BrandSettings;
  updatedAt: string;
}

function loadConfig(): PersistedConfig {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as Partial<PersistedConfig>;
      return {
        spreadsheetId: parsed.spreadsheetId || process.env.GOOGLE_SPREADSHEET_ID || null,
        spreadsheetTitle: parsed.spreadsheetTitle || null,
        spreadsheetUrl: parsed.spreadsheetUrl || null,
        branding: sanitizeBrandingInput(parsed.branding || DEFAULT_BRANDING),
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // ignore corrupt file
  }
  return {
    spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID || null,
    spreadsheetTitle: null,
    spreadsheetUrl: null,
    branding: { ...DEFAULT_BRANDING },
    updatedAt: new Date().toISOString(),
  };
}

function saveConfig(cfg: PersistedConfig) {
  appConfig = cfg;
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch {
    // non-fatal if filesystem is read-only
  }
}

let appConfig: PersistedConfig = loadConfig();
let lastKnownRevisionHash: string | null = null;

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

  // Verify access token with Google tokeninfo endpoint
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
  let email = (info.email || '').toLowerCase();
  let name = email ? email.split('@')[0] : 'VTI User';

  // Fallback to userinfo if email not present in tokeninfo
  if (!email) {
    const uRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (uRes.ok) {
      const u = (await uRes.json()) as { email?: string; name?: string };
      email = (u.email || '').toLowerCase();
      name = u.name || name;
    }
  } else {
    // Try fetching display name best-effort
    const uRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    }).catch(() => null);
    if (uRes && uRes.ok) {
      const u = (await uRes.json()) as { name?: string };
      if (u.name) name = u.name;
    }
  }

  if (!email) {
    // Allow Sheets-scoped tokens even if email scope was omitted by verifying client header email only against fallback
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

function resolveUserRole(
  email: string,
  users: UserAccessRecord[]
): { role: UserRole; territories: string; displayName?: string } {
  const norm = email.toLowerCase();
  const found = users.find((u) => (u.email || '').toLowerCase() === norm && u.active !== 'N');
  if (found) {
    return {
      role: found.role || 'Viewer',
      territories: found.territories || 'Pan-India',
      displayName: found.displayName,
    };
  }
  if (norm === DEFAULT_ADMIN_EMAIL || users.length === 0) {
    return { role: 'Administrator', territories: 'Pan-India' };
  }
  return { role: 'Viewer', territories: 'Assigned' };
}

function isValidTab(tab: string): tab is SheetTabName {
  return (ALL_SHEET_TABS as string[]).includes(tab);
}

// Express App + HTTP Server + WebSocket Server
const app = express();
app.use(express.json({ limit: '5mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface WsClient {
  ws: WebSocket;
  user: OnlineUser;
}

const clients = new Map<string, WsClient>();

function broadcast(event: string, payload: unknown) {
  const msg = JSON.stringify({ event, payload, timestamp: new Date().toISOString() });
  for (const client of clients.values()) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(msg);
    }
  }
}

function broadcastPresence() {
  const list = Array.from(clients.values()).map((c) => c.user);
  broadcast('presence:update', { onlineUsers: list });
}

wss.on('connection', (ws) => {
  const clientId = crypto.randomUUID();
  let registered = false;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as {
        type?: string;
        email?: string;
        displayName?: string;
        role?: UserRole;
      };
      if (msg.type === 'register' && msg.email) {
        clients.set(clientId, {
          ws,
          user: {
            clientId,
            email: msg.email,
            displayName: msg.displayName || msg.email.split('@')[0],
            role: msg.role || 'Viewer',
            connectedAt: new Date().toISOString(),
          },
        });
        registered = true;
        ws.send(JSON.stringify({ event: 'registered', payload: { clientId } }));
        broadcastPresence();
      } else if (msg.type === 'ping') {
        ws.send(JSON.stringify({ event: 'pong', payload: {} }));
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    if (registered) {
      clients.delete(clientId);
      broadcastPresence();
    }
  });
});

// Helper to log audit event non-blocking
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

// Routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Public read endpoint so signed-out landing screen renders the latest logo & theme
app.get('/api/branding', (_req, res) => {
  res.json({ branding: appConfig.branding });
});

app.put('/api/branding', async (req, res) => {
  try {
    const caller = await verifyGoogleToken(req);

    // Enforce Administrator role when spreadsheet & Users tab are configured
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
        // Fallback: allow only default admin email if sheet users lookup fails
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
        error: 'Logo must be a valid https:// URL, /assets/ path, or PNG/JPEG/WebP/GIF image under 2 MB.',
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
      res.status(403).json({ error: 'Only Administrators can import initial workbook data.' });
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
      res.status(404).json({ error: 'No Google Spreadsheet connected yet.', code: 'NO_SHEET' });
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

// Create record in Google Sheets tab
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

    const usersRows = await readTabRowsWithRowNumbers(appConfig.spreadsheetId, 'Users', caller.accessToken);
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
      res.status(403).json({ error: 'Only Administrators can modify master data or assumptions.' });
      return;
    }
    if (!perms.canCreate) {
      res.status(403).json({ error: `Role "${roleInfo.role}" has read-only access and cannot create records.` });
      return;
    }

    const existingRows = await readTabRowsWithRowNumbers(appConfig.spreadsheetId, tab, caller.accessToken);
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

    // Normalize numeric columns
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

// Update record with optimistic concurrency conflict check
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

    const usersRows = await readTabRowsWithRowNumbers(appConfig.spreadsheetId, 'Users', caller.accessToken);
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
      res.status(403).json({ error: 'Only Administrators can modify master data or assumptions.' });
      return;
    }
    if (!perms.canEdit) {
      res.status(403).json({ error: `Role "${roleInfo.role}" does not have edit permission.` });
      return;
    }

    const rows = await readTabRowsWithRowNumbers(appConfig.spreadsheetId, tab, caller.accessToken);
    const target = rows.find((r) => String(r.record.id) === id);
    if (!target) {
      res.status(404).json({ error: `Record ${id} was not found in ${tab}. It may have been deleted.` });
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

// Delete record (Administrator only)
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

    const usersRows = await readTabRowsWithRowNumbers(appConfig.spreadsheetId, 'Users', caller.accessToken);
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

    const rows = await readTabRowsWithRowNumbers(appConfig.spreadsheetId, tab, caller.accessToken);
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

// Mount Vite in dev or serve dist in prod
async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, '.');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VTI MIS server running on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
