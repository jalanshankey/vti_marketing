import React, { useState } from 'react';
import { ExternalLink, FileSpreadsheet, RefreshCw, Shield, Upload } from 'lucide-react';
import { useMis } from '../../context/MisContext';
import { formatDateTime } from '../../shared/calculations';
import { CrudModuleView, type FieldDef } from '../CrudModuleView';
import { BrandingTab } from './BrandingTab';
import { EnvironmentTab } from './EnvironmentTab';
import type {
  AssumptionRecord,
  MasterDataRecord,
  UserAccessRecord,
  UserRole,
} from '../../shared/types';

type AdminTab =
  | 'connection'
  | 'branding'
  | 'assumptions'
  | 'master'
  | 'users'
  | 'audit'
  | 'env'
  | 'docs';

const ROLE_OPTIONS: UserRole[] = [
  'Administrator',
  'Management',
  'Sales Manager',
  'Sales Engineer',
  'Viewer',
];

export const AdminView: React.FC = () => {
  const {
    db,
    syncStatus,
    syncNow,
    connectSpreadsheet,
    importWorkbook,
    permissions,
    requestConfirm,
    createRecord,
    notify,
  } = useMis();
  const [activeTab, setActiveTab] = useState<AdminTab>('connection');
  const [sheetInput, setSheetInput] = useState(syncStatus.spreadsheetId || '');
  const [busy, setBusy] = useState(false);

  const hasValvetechViewer = db.Users.some(
    (u) => (u.email || '').trim().toLowerCase() === 'valvetech2810@gmail.com'
  );

  const handleAddDefaultViewer = async () => {
    if (!permissions.canEditUsers || hasValvetechViewer || busy) return;
    setBusy(true);
    try {
      const ok = await createRecord(
        'Users',
        {
          email: 'valvetech2810@gmail.com',
          displayName: 'Valve Tech Viewer',
          role: 'Viewer',
          territories: 'Pan-India',
          active: 'Y',
          notes: 'Default read-only Viewer account',
        },
        true
      );
      if (ok) notify('valvetech2810@gmail.com added to Users sheet as Viewer.', 'success');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'connection', label: 'Google Sheets' },
    { id: 'branding', label: 'Branding & Theme' },
    { id: 'assumptions', label: 'Assumptions' },
    { id: 'master', label: 'Master Data' },
    { id: 'users', label: 'Users & Roles' },
    { id: 'audit', label: 'Audit Log' },
    ...(permissions.canEditConfig ? [{ id: 'env' as AdminTab, label: 'Environment' }] : []),
    { id: 'docs', label: 'Setup Guide' },
  ];

  const handleReconnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sheetInput.trim()) return;
    requestConfirm({
      title: 'Switch Connected Google Spreadsheet?',
      description: `This updates the active central database to "${sheetInput.trim()}". Existing spreadsheets are never deleted.`,
      confirmLabel: 'Connect Sheet',
      onConfirm: async () => {
        setBusy(true);
        try {
          await connectSpreadsheet(sheetInput.trim());
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleImportWorkbook = () => {
    requestConfirm({
      title: 'Import Initial VTI Workbook Data?',
      description:
        'Imports VTI MIS records (156 projects, 5 dealers, 30 prospects, 20 strategic accounts, baseline assumptions & master lists) into empty tabs only. Non-empty tabs will not be overwritten.',
      confirmLabel: 'Import to Sheets',
      onConfirm: async () => {
        setBusy(true);
        try {
          await importWorkbook();
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const assumptionFields: FieldDef[] = [
    { name: 'key', label: 'Assumption Key', type: 'text', required: true },
    { name: 'label', label: 'Display Label', type: 'text', required: true },
    { name: 'value', label: 'Value', type: 'text', required: true },
    { name: 'unit', label: 'Unit', type: 'select', options: ['%', 'date', 'text', '₹ Cr'] },
    { name: 'description', label: 'Description', type: 'textarea', fullWidth: true },
  ];

  const masterFields: FieldDef[] = [
    {
      name: 'category',
      label: 'List Category',
      type: 'select',
      required: true,
      options: ['State', 'Territory', 'Sector', 'Project Stage', 'Dealer Status', 'Prospect Status', 'Visit Type', 'Account Type', 'Employee'],
    },
    { name: 'value', label: 'Option Value', type: 'text', required: true },
    { name: 'sortOrder', label: 'Sort Order', type: 'number', defaultValue: 1 },
    { name: 'active', label: 'Active', type: 'select', options: ['Y', 'N'], defaultValue: 'Y' },
    { name: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
  ];

  const userFields: FieldDef[] = [
    { name: 'email', label: 'Google Email', type: 'email', required: true },
    { name: 'displayName', label: 'Full Name', type: 'text', required: true },
    { name: 'role', label: 'Role', type: 'select', required: true, options: ROLE_OPTIONS, defaultValue: 'Sales Engineer' },
    { name: 'territories', label: 'Assigned Territories', type: 'text', defaultValue: 'Pan-India' },
    { name: 'active', label: 'Active', type: 'select', options: ['Y', 'N'], defaultValue: 'Y' },
    { name: 'notes', label: 'Notes', type: 'textarea', fullWidth: true },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-[var(--brand-primary)]">
          Administration &amp; Google Sheets Settings
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Manage central spreadsheet connection, calculation assumptions, master dropdowns, users, and audit trail.
        </p>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === t.id
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'branding' && <BrandingTab />}

      {activeTab === 'env' && <EnvironmentTab />}

      {activeTab === 'connection' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--brand-primary)] flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[var(--brand-accent-strong)]" />
                Connected Google Spreadsheet
              </h3>
              <span className="text-xs font-semibold text-emerald-700">
                {syncStatus.state}
              </span>
            </div>
            <div className="text-xs space-y-2 text-slate-600">
              <div>
                <span className="text-slate-400">Title:</span>{' '}
                <strong className="text-[#0B1D34]">{syncStatus.spreadsheetTitle || '—'}</strong>
              </div>
              <div className="font-mono text-[11px] break-all">
                <span className="text-slate-400 font-sans">Spreadsheet ID:</span>{' '}
                {syncStatus.spreadsheetId || '—'}
              </div>
              <div>
                <span className="text-slate-400">Last Synced:</span>{' '}
                <span className="font-mono">{formatDateTime(syncStatus.lastSyncedAt)}</span>
              </div>
              <div>
                <span className="text-slate-400">Online Collaborators:</span>{' '}
                <span className="font-mono">{syncStatus.onlineUsers.length || 1}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {syncStatus.spreadsheetUrl && (
                <a
                  href={syncStatus.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold"
                >
                  Open in Google Sheets
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={() => void syncNow(false, true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Now
              </button>
              {permissions.canEditConfig && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleImportWorkbook}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#C8922E] text-[#8F6112] bg-[#FFFBF2] text-xs font-semibold cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import Empty Workbook Tabs
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={handleReconnect}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h3 className="text-sm font-bold text-[#0B1D34]">Change Master Spreadsheet</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Administrators can securely point the application to a different Google
              Spreadsheet URL or ID. Missing module tabs are initialized automatically.
            </p>
            <input
              type="text"
              value={sheetInput}
              disabled={!permissions.canEditConfig}
              onChange={(e) => setSheetInput(e.target.value)}
              placeholder="Paste Google Sheets URL or ID"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#112B4A] disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={!permissions.canEditConfig || busy}
              className="px-4 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Connect Spreadsheet
            </button>
            {!permissions.canEditConfig && (
              <div className="text-[11px] text-amber-800">
                Only Administrators can change the connected Google Spreadsheet ID.
              </div>
            )}
          </form>

          {/* Module row counts */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-sm font-bold text-[#0B1D34] mb-3">Worksheet Tab Health</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 text-xs">
              {(Object.keys(db) as (keyof typeof db)[]).map((tabName) => (
                <div key={tabName} className="border border-slate-200 rounded-lg px-3 py-2.5">
                  <div className="font-mono text-[11px] text-slate-500 truncate">{tabName}</div>
                  <div className="font-display text-base font-bold text-[#0B1D34] tabular-nums mt-0.5">
                    {db[tabName].length} rows
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'assumptions' && (
        <CrudModuleView<AssumptionRecord>
          tab="Assumptions"
          title="Opportunity Calculation Assumptions"
          subtitle="Formula-driven parameters controlling valve opportunity and VTI target estimates across all dashboards."
          rows={db.Assumptions}
          fields={assumptionFields}
          allowCreateOverride={permissions.canManageAdmin}
          allowEditOverride={permissions.canManageAdmin}
          exportFilename="VTI_Assumptions"
          recordLabel={(r) => r.label}
          searchKeys={(r) => [r.key, r.label, r.value, r.description].join(' ')}
          columns={[
            { key: 'key', label: 'Key', render: (r) => <span className="font-mono text-[#0B1D34]">{r.key}</span> },
            { key: 'label', label: 'Label', render: (r) => <span className="font-semibold">{r.label}</span> },
            { key: 'value', label: 'Value', align: 'right', render: (r) => <span className="font-mono font-bold text-[#0B1D34]">{r.value} {r.unit === '%' ? '%' : ''}</span> },
            { key: 'description', label: 'Description' },
          ]}
        />
      )}

      {activeTab === 'master' && (
        <CrudModuleView<MasterDataRecord>
          tab="Master_Data"
          title="Master Data Lists"
          subtitle="Add or retire dropdown values for states, territories, sectors, project stages, dealer/prospect statuses, and employees."
          rows={db.Master_Data}
          fields={masterFields}
          allowCreateOverride={permissions.canManageAdmin}
          allowEditOverride={permissions.canManageAdmin}
          exportFilename="VTI_Master_Data"
          recordLabel={(r) => `${r.category}: ${r.value}`}
          searchKeys={(r) => [r.category, r.value, r.notes].join(' ')}
          filters={[
            {
              key: 'category',
              label: 'Categories',
              options: ['State', 'Territory', 'Sector', 'Project Stage', 'Dealer Status', 'Prospect Status', 'Visit Type', 'Account Type', 'Employee'],
              match: (r, v) => r.category === v,
            },
          ]}
          columns={[
            { key: 'category', label: 'Category', render: (r) => <span className="font-semibold text-[#0B1D34]">{r.category}</span> },
            { key: 'value', label: 'Value' },
            { key: 'sortOrder', label: 'Order', align: 'right' },
            { key: 'active', label: 'Active' },
            { key: 'notes', label: 'Notes' },
          ]}
        />
      )}

      {activeTab === 'users' && (
        <CrudModuleView<UserAccessRecord>
          tab="Users"
          title="Authorized Users & Role Permissions"
          subtitle="Control who can view, create, edit, delete, or administer the VTI MIS."
          rows={db.Users}
          fields={userFields}
          allowCreateOverride={permissions.canEditUsers}
          allowEditOverride={permissions.canEditUsers}
          exportFilename="VTI_Authorized_Users"
          recordLabel={(r) => `${r.displayName} (${r.role})`}
          searchKeys={(r) => [r.email, r.displayName, r.role, r.territories].join(' ')}
          topSlot={
            <div className="space-y-3">
              {permissions.canEditUsers && !hasValvetechViewer && (
                <div className="bg-[#FFFDF8] border border-[#E7CFA0] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="text-slate-700">
                    <span className="font-mono font-semibold text-[#0B1D34]">
                      valvetech2810@gmail.com
                    </span>{' '}
                    already has default <strong>Viewer</strong> access in the app, but is not yet listed in your live <code>Users</code> sheet tab.
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAddDefaultViewer()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    Add to Users Sheet
                  </button>
                </div>
              )}
              <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-600 grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div><strong className="text-[#0B1D34] block">Administrator</strong>Full CRUD, deletes, users &amp; sheet config</div>
                <div><strong className="text-[#0B1D34] block">Management</strong>All dashboards, reports &amp; exports (read-only)</div>
                <div><strong className="text-[#0B1D34] block">Sales Manager</strong>Create, edit &amp; export across territories</div>
                <div><strong className="text-[#0B1D34] block">Sales Engineer</strong>Create, edit &amp; export assigned records</div>
                <div><strong className="text-[#0B1D34] block">Viewer</strong>Read-only view access</div>
              </div>
            </div>
          }
          columns={[
            { key: 'displayName', label: 'Name', render: (r) => <span className="font-semibold text-[#0B1D34]">{r.displayName}</span> },
            { key: 'email', label: 'Google Email', render: (r) => <span className="font-mono">{r.email}</span> },
            { key: 'role', label: 'Role', render: (r) => <span className="inline-flex items-center gap-1 font-medium text-[#112B4A]"><Shield className="w-3 h-3 text-[#C8922E]" />{r.role}</span> },
            { key: 'territories', label: 'Territories' },
            { key: 'active', label: 'Active' },
          ]}
        />
      )}

      {activeTab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-bold text-[#0B1D34]">Live Audit Log</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Immutable change history persisted to the Audit_Log Google Sheet tab
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[720px]">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="text-left px-4 py-2.5">Timestamp</th>
                  <th className="text-left px-4 py-2.5">Actor</th>
                  <th className="text-left px-4 py-2.5">Action</th>
                  <th className="text-left px-4 py-2.5">Module / Record</th>
                  <th className="text-left px-4 py-2.5">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...db.Audit_Log].reverse().slice(0, 100).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-[11px] whitespace-nowrap">
                      {formatDateTime(log.timestamp)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-[#0B1D34]">{log.actorName}</div>
                      <div className="text-[10px] text-slate-500">{log.actorRole}</div>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">{log.action}</td>
                    <td className="px-4 py-2.5 font-mono text-[11px]">
                      {log.module} · {log.recordId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{log.summary}</td>
                  </tr>
                ))}
                {db.Audit_Log.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      No audit entries yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'docs' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6 text-sm text-slate-700 leading-relaxed max-w-4xl">
          <section>
            <h3 className="text-base font-bold text-[#0B1D34]">1. Google Sheets Backend Setup</h3>
            <ol className="list-decimal pl-5 mt-2 space-y-1.5 text-xs sm:text-sm">
              <li>Sign in with your corporate Google account and click <strong>Create Master Spreadsheet</strong> (or connect an existing Sheet URL/ID).</li>
              <li>The spreadsheet automatically creates 13 database tabs plus a formula-driven <code>Dashboard_Summary</code> tab with frozen header rows.</li>
              <li>Never merge cells or delete Column A (<code>id</code>) or the final audit columns (<code>createdAt</code>, <code>updatedAt</code>, <code>version</code>) in database tabs.</li>
              <li>Direct edits or new rows entered in Google Sheets are detected automatically by background sync every 20 seconds and broadcast to all connected users.</li>
            </ol>
          </section>
          <section>
            <h3 className="text-base font-bold text-[#0B1D34]">2. Adding Users &amp; Assigning Roles</h3>
            <ol className="list-decimal pl-5 mt-2 space-y-1.5 text-xs sm:text-sm">
              <li>Share the Master Google Spreadsheet in Google Drive with each authorized employee&apos;s Google email (Viewer access for Viewer/Management roles; Editor access for Sales Engineer/Sales Manager/Admin).</li>
              <li>Open <strong>Admin &amp; Sheets → Users &amp; Roles</strong> and click <strong>Add New</strong> with the exact same Google email and desired role.</li>
              <li>Unlisted emails default to read-only <strong>Viewer</strong> access and cannot mutate records via the API.</li>
            </ol>
          </section>
          <section>
            <h3 className="text-base font-bold text-[#0B1D34]">3. Live Two-Way Sync &amp; Conflict Handling</h3>
            <p className="mt-2 text-xs sm:text-sm">
              Every app mutation passes through the server API with role validation and optimistic version checking (<code>expectedVersion</code>). If two users or a direct Google Sheet edit modify the same row simultaneously, the server returns a conflict comparison dialog allowing the user to keep the latest Google Sheet version or overwrite safely.
            </p>
          </section>
          <section>
            <h3 className="text-base font-bold text-[var(--brand-primary)]">4. GitHub &amp; Vercel Deployment</h3>
            <ol className="list-decimal pl-5 mt-2 space-y-1.5 text-xs sm:text-sm">
              <li>
                Push the repository to GitHub (the <code>.gitignore</code> excludes <code>.env*</code>, <code>.vti-config.json</code>, and <code>node_modules/</code>).
              </li>
              <li>
                Import the GitHub repo into Vercel. The included <code>vercel.json</code> runs <code>npm run build:web</code>, serves <code>dist/</code>, and routes <code>/api/*</code> to the serverless entry at <code>api/index.ts</code>.
              </li>
              <li>
                In <strong>Vercel → Project Settings → Environment Variables</strong>, add:
                <code>GOOGLE_SPREADSHEET_ID</code> (your Master Sheet ID), <code>VTI_ADMIN_EMAIL</code> (bootstrap admin Google email), and <code>NODE_ENV=production</code>.
              </li>
              <li>
                Add your <code>*.vercel.app</code> URL (and any custom domain) to <strong>Firebase Console → Authentication → Settings → Authorized domains</strong> and to your <strong>Google Cloud OAuth 2.0 Client ID → Authorized JavaScript origins</strong> to prevent Google Sign-In errors.
              </li>
              <li>
                On Vercel serverless, live updates run via automatic 20-second Google Sheets polling (persistent WebSockets and disk writes to <code>.vti-config.json</code> are used on Node.js / Cloud Run hosts with <code>npm run build</code> and <code>npm start</code>).
              </li>
            </ol>
            <p className="mt-2 text-xs text-slate-500">
              See <code>GITHUB_VERCEL_SETUP.md</code> in the repository root for the full step-by-step checklist.
            </p>
          </section>
        </div>
      )}
    </div>
  );
};
