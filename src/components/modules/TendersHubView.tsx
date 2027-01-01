import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useMis } from '../../context/MisContext';
import { api, type TenderStatusResponse } from '../../lib/api';
import { exportToCsv, exportToExcel } from '../../lib/exportUtils';
import { formatCr } from '../../shared/calculations';
import {
  SOURCE_TENDER_PDFS,
  TENDER_PORTALS,
  WATER_DIVISION_TENDERS,
  buildDaysRemaining,
  toBidResultPayload,
  type OnlineTenderItem,
  type TenderPortalInfo,
} from '../../shared/waterDivisionTenders';
import type { IntroMailPrefill } from '../IntroMailComposer';
import { MorningTenderRoster } from '../MorningTenderRoster';

type HubTab = 'roster' | 'live' | 'portals' | 'import' | 'schedule';
type UrgencyFilter = 'all' | 'soon' | 'upcoming' | 'closed';

interface CsvPreviewRow {
  tenderRef: string;
  customer: string;
  projectName: string;
  valveDescription: string;
  quantity: string;
  estimatedValueCr: number | null;
  bidDate: string;
  remarks: string;
  duplicate: boolean;
}

function parseCsvText(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function parseNumberOrNull(raw: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[₹,\s]/g, '');
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function formatDaysLabel(days: number): { text: string; tone: string } {
  if (days < 0) return { text: `Closed ${Math.abs(days)}d ago`, tone: 'text-slate-400' };
  if (days === 0) return { text: 'Closes today', tone: 'text-red-700 font-semibold' };
  if (days <= 7) return { text: `${days}d left`, tone: 'text-amber-700 font-semibold' };
  return { text: `${days}d left`, tone: 'text-emerald-700' };
}

export const TendersHubView: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const { db, permissions, userProfile, createRecord, notify } = useMis();

  const [activeTab, setActiveTab] = useState<HubTab>('live');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'GeM Bid' | 'E-Procurement Tender'>('all');
  const [portalFilter, setPortalFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState<UrgencyFilter>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<OnlineTenderItem | null>(null);
  const [portalCategory, setPortalCategory] = useState<string>('All');

  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<{ done: number; total: number } | null>(null);

  const [statusData, setStatusData] = useState<TenderStatusResponse | null>(null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  const [csvFileName, setCsvFileName] = useState('');
  const [csvRows, setCsvRows] = useState<CsvPreviewRow[]>([]);
  const [csvError, setCsvError] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  useEffect(() => {
    api
      .getTenderStatus()
      .then((res) => setStatusData(res))
      .catch(() => {
        // Keep local calculations visible if offline
      });
  }, []);

  const syncedRefSet = useMemo(() => {
    const s = new Set<string>();
    db.Bid_Results.forEach((b) => {
      if (b.tenderRef) s.add(b.tenderRef.trim().toLowerCase());
    });
    return s;
  }, [db.Bid_Results]);

  const missingTenders = useMemo(
    () =>
      WATER_DIVISION_TENDERS.filter(
        (t) => !syncedRefSet.has(t.tenderRef.trim().toLowerCase())
      ),
    [syncedRefSet]
  );

  const syncedCount = WATER_DIVISION_TENDERS.length - missingTenders.length;
  const gemCount = useMemo(
    () => WATER_DIVISION_TENDERS.filter((t) => t.sourceType === 'GeM Bid').length,
    []
  );
  const eprocCount = WATER_DIVISION_TENDERS.length - gemCount;

  const closingSoonCount = useMemo(
    () =>
      WATER_DIVISION_TENDERS.filter((t) => {
        const d = buildDaysRemaining(t.closesDateIso);
        return d >= 0 && d <= 7;
      }).length,
    []
  );

  const portals = useMemo(
    () => Array.from(new Set(WATER_DIVISION_TENDERS.map((t) => t.portal))).sort(),
    []
  );
  const states = useMemo(
    () => Array.from(new Set(WATER_DIVISION_TENDERS.map((t) => t.state).filter(Boolean))).sort(),
    []
  );

  const filteredTenders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return WATER_DIVISION_TENDERS.filter((t) => {
      if (sourceFilter !== 'all' && t.sourceType !== sourceFilter) return false;
      if (portalFilter && t.portal !== portalFilter) return false;
      if (stateFilter && t.state !== stateFilter) return false;
      const days = buildDaysRemaining(t.closesDateIso);
      if (urgencyFilter === 'soon' && (days < 0 || days > 7)) return false;
      if (urgencyFilter === 'upcoming' && days < 0) return false;
      if (urgencyFilter === 'closed' && days >= 0) return false;
      if (q) {
        const hay = [
          t.tenderRef,
          t.title,
          t.organization,
          t.ministryOrDept,
          t.portal,
          t.state,
          t.city,
          t.category,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.closesDateIso.localeCompare(b.closesDateIso));
  }, [portalFilter, search, sourceFilter, stateFilter, urgencyFilter]);

  const handleSyncMissing = async () => {
    if (!permissions.canCreate || missingTenders.length === 0 || syncing) return;
    setSyncing(true);
    setSyncProgress({ done: 0, total: missingTenders.length });
    let createdCount = 0;
    for (let i = 0; i < missingTenders.length; i += 1) {
      const item = missingTenders[i];
      const ok = await createRecord('Bid_Results', toBidResultPayload(item), true);
      if (ok) createdCount += 1;
      setSyncProgress({ done: i + 1, total: missingTenders.length });
    }
    setSyncing(false);
    setSyncProgress(null);
    if (createdCount > 0) {
      notify(
        `Synced ${createdCount} Water Division tender(s) to Bid_Results in Google Sheets.`,
        'success'
      );
    }
  };

  const handleSyncOne = async (item: OnlineTenderItem) => {
    if (!permissions.canCreate || syncing) return;
    if (syncedRefSet.has(item.tenderRef.trim().toLowerCase())) {
      notify(`${item.tenderRef} is already synced to Bid_Results.`, 'info');
      return;
    }
    setSyncing(true);
    const ok = await createRecord('Bid_Results', toBidResultPayload(item), true);
    setSyncing(false);
    if (ok) notify(`Synced ${item.tenderRef} to Bid_Results.`, 'success');
  };

  const handleCreateFollowUpTask = async (item: OnlineTenderItem) => {
    if (!permissions.canCreate) return;
    const due = item.closesDateIso || new Date().toISOString().slice(0, 10);
    const ok = await createRecord(
      'Activities',
      {
        description: `Evaluate & prepare bid for ${item.tenderRef} (${item.organization})`,
        linkedEntityType: 'Tender',
        linkedEntityName: item.tenderRef,
        assignedEmployee: userProfile.displayName || 'Unassigned',
        priority: buildDaysRemaining(item.closesDateIso) <= 7 ? 'High' : 'Medium',
        dueDate: due,
        status: 'Pending',
        completionDate: '',
        remarks: `Portal: ${item.portal} | Value: ${item.valueLabel} | ${item.portalUrl}`,
      },
      true
    );
    if (ok) notify(`Follow-up task added for ${item.tenderRef}.`, 'success');
  };

  const handleRefreshNow = async () => {
    setRefreshingStatus(true);
    try {
      const updated = await api.refreshTenders();
      setStatusData(updated);
      notify('Tender countdowns and refresh timestamp updated.', 'success');
    } catch (err) {
      notify((err as Error).message || 'Could not refresh tender status.', 'error');
    } finally {
      setRefreshingStatus(false);
    }
  };

  const handleExport = (fmt: 'csv' | 'xlsx') => {
    const headers = [
      'Tender Ref',
      'Source',
      'Title',
      'Organization',
      'Ministry / Dept',
      'Portal',
      'Tier',
      'State',
      'City',
      'Qty',
      'Value Band',
      'Est. Value (Cr)',
      'Closes',
      'Days Left',
      'Sheet Status',
      'Portal URL',
    ];
    const rows = filteredTenders.map((t) => [
      t.tenderRef,
      t.sourceType,
      t.title,
      t.organization,
      t.ministryOrDept,
      t.portal,
      t.tier,
      t.state,
      t.city,
      t.quantity,
      t.valueLabel,
      t.estimatedValueCr ?? '',
      t.closesLabel,
      buildDaysRemaining(t.closesDateIso),
      syncedRefSet.has(t.tenderRef.trim().toLowerCase()) ? 'Synced' : 'Not synced',
      t.portalUrl,
    ]);
    if (fmt === 'csv') exportToCsv('VTI_Online_Valve_Tenders', headers, rows);
    else exportToExcel('VTI_Online_Valve_Tenders', 'Online Tenders', headers, rows);
  };

  const handleCsvFile = (file: File | null) => {
    setCsvError('');
    setCsvRows([]);
    if (!file) {
      setCsvFileName('');
      return;
    }
    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const table = parseCsvText(text);
        if (table.length < 2) {
          setCsvError('The selected CSV needs a header row and at least one tender row.');
          return;
        }
        const headers = table[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
        const findIdx = (keys: string[]) =>
          headers.findIndex((h) => keys.some((k) => h.includes(k)));

        const iRef = findIdx(['tenderref', 'bidno', 'ref', 'tenderid', 'bidid']);
        const iTitle = findIdx(['title', 'description', 'item', 'valve', 'project']);
        const iOrg = findIdx(['buyer', 'org', 'customer', 'dept', 'department']);
        const iQty = findIdx(['qty', 'quantity']);
        const iVal = findIdx(['estimatedvalue', 'valuecr', 'value']);
        const iClose = findIdx(['closes', 'closingdate', 'biddate', 'duedate', 'enddate']);
        const iPortal = findIdx(['portal', 'source']);
        const iState = findIdx(['state', 'location', 'city']);

        if (iRef === -1 && iTitle === -1) {
          setCsvError(
            'Could not find a Tender Ref / Bid No or Title column. Check your CSV header names.'
          );
          return;
        }

        const parsed: CsvPreviewRow[] = table.slice(1).map((cols, idx) => {
          const tenderRef =
            (iRef >= 0 ? cols[iRef] : '') || `CSV-${new Date().toISOString().slice(0, 10)}-${idx + 1}`;
          const title = iTitle >= 0 ? cols[iTitle] : tenderRef;
          const customer = (iOrg >= 0 ? cols[iOrg] : '') || 'Not specified';
          const rawClose = iClose >= 0 ? cols[iClose] : '';
          const isoMatch = rawClose.match(/\d{4}-\d{2}-\d{2}/);
          const remarksParts = [
            `Source: CSV Upload (${file.name})`,
            iPortal >= 0 && cols[iPortal] ? `Portal: ${cols[iPortal]}` : null,
            iState >= 0 && cols[iState] ? `Location: ${cols[iState]}` : null,
            rawClose ? `Closes: ${rawClose}` : null,
          ].filter(Boolean);

          return {
            tenderRef,
            customer,
            projectName: title.length > 90 ? `${title.slice(0, 87).trim()}...` : title,
            valveDescription: title,
            quantity: iQty >= 0 ? cols[iQty] : '',
            estimatedValueCr: iVal >= 0 ? parseNumberOrNull(cols[iVal]) : null,
            bidDate: isoMatch ? isoMatch[0] : '',
            remarks: remarksParts.join(' | '),
            duplicate: syncedRefSet.has(tenderRef.trim().toLowerCase()),
          };
        });

        setCsvRows(parsed);
      } catch {
        setCsvError('Failed to read the CSV file. Ensure it is UTF-8 encoded text.');
      }
    };
    reader.readAsText(file);
  };

  const handleImportCsv = async () => {
    if (!permissions.canCreate || importingCsv) return;
    const toImport = csvRows.filter((r) => !r.duplicate);
    if (toImport.length === 0) {
      notify('All rows in this CSV already exist in Bid_Results.', 'info');
      return;
    }
    setImportingCsv(true);
    let count = 0;
    for (const row of toImport) {
      const ok = await createRecord(
        'Bid_Results',
        {
          tenderRef: row.tenderRef,
          customer: row.customer,
          projectName: row.projectName,
          valveDescription: row.valveDescription,
          quantity: row.quantity,
          estimatedValueCr: row.estimatedValueCr,
          vtiQuotedValueCr: null,
          winningBidder: '',
          winningPriceCr: null,
          competitor: '',
          result: 'Pending',
          reason: '',
          bidDate: row.bidDate,
          remarks: row.remarks,
        },
        true
      );
      if (ok) count += 1;
    }
    setImportingCsv(false);
    setCsvRows([]);
    setCsvFileName('');
    if (count > 0) {
      notify(`Imported ${count} tender(s) into Bid_Results.`, 'success');
    }
  };

  const portalCategories = ['All', 'National Public', 'State e-Procure', 'PSU / Enterprise', 'Global / Private'];
  const filteredPortals: TenderPortalInfo[] = useMemo(
    () =>
      portalCategory === 'All'
        ? TENDER_PORTALS
        : TENDER_PORTALS.filter((p) => p.category === portalCategory),
    [portalCategory]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1D34]">
            Live Valve Tenders Hub
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Water Division GeM bids and E-Procurement tenders, organized in one calm workspace with daily 12:00 AM IST countdown refresh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {permissions.canCreate && missingTenders.length > 0 && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncMissing()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {syncing && syncProgress
                ? `Syncing ${syncProgress.done}/${syncProgress.total}...`
                : `Sync Missing to Sheet (${missingTenders.length})`}
            </button>
          )}
          <button
            type="button"
            disabled={refreshingStatus}
            onClick={() => void handleRefreshNow()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1D34] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
            Refresh Now
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiTile
          label="Total Tracked Tenders"
          value={String(WATER_DIVISION_TENDERS.length)}
          sub={`${gemCount} GeM bids · ${eprocCount} E-Procure`}
        />
        <KpiTile
          label="Synced to Sheet"
          value={`${syncedCount} / ${WATER_DIVISION_TENDERS.length}`}
          sub="Bid_Results tab (deduplicated)"
        />
        <KpiTile
          label="Closing ≤ 7 Days"
          value={String(closingSoonCount)}
          sub="Pending bids requiring action"
          highlight={closingSoonCount > 0}
        />
        <KpiTile
          label="Next Auto-Refresh"
          value="12:00 AM IST"
          sub={
            statusData?.lastRefresh?.at
              ? `Last: ${new Date(statusData.lastRefresh.at).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`
              : 'Daily Vercel Cron'
          }
        />
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {(
          [
            { id: 'roster', label: `Morning Roster (${closingSoonCount})` },
            { id: 'live', label: `Live Tenders (${WATER_DIVISION_TENDERS.length})` },
            { id: 'portals', label: `Portal Launchpad (${TENDER_PORTALS.length})` },
            { id: 'import', label: 'Import CSV' },
            { id: 'schedule', label: 'Refresh & Schedule' },
          ] as { id: HubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === tab.id
                ? 'border-[var(--brand-primary)] text-[var(--brand-primary)]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 0: Morning Roster (Next 3 & 7 Days) */}
      {activeTab === 'roster' && <MorningTenderRoster showOpenHubButton={false} />}

      {/* Tab 1: Live Tenders */}
      {activeTab === 'live' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, buyer, valve type, state..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[var(--brand-primary)]"
              />
            </div>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="all">All Sources</option>
              <option value="GeM Bid">GeM Bids ({gemCount})</option>
              <option value="E-Procurement Tender">E-Procure ({eprocCount})</option>
            </select>
            <select
              value={portalFilter}
              onChange={(e) => setPortalFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="">All Portals</option>
              {portals.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="">All States</option>
              {states.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value as UrgencyFilter)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="all">Any Closing Date</option>
              <option value="soon">Closing ≤ 7 Days</option>
              <option value="upcoming">Upcoming / Open</option>
              <option value="closed">Closed</option>
            </select>
            {permissions.canExport && (
              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={() => handleExport('xlsx')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel
                </button>
                <button
                  type="button"
                  onClick={() => handleExport('csv')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  CSV
                </button>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref / Portal</th>
                    <th className="px-4 py-3 font-semibold">Buyer &amp; Requirement</th>
                    <th className="px-4 py-3 font-semibold">Location</th>
                    <th className="px-4 py-3 font-semibold text-right">Value</th>
                    <th className="px-4 py-3 font-semibold">Closing</th>
                    <th className="px-4 py-3 font-semibold">Sheet</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTenders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No tenders match the active filters.
                      </td>
                    </tr>
                  ) : (
                    filteredTenders.map((t) => {
                      const days = buildDaysRemaining(t.closesDateIso);
                      const daysInfo = formatDaysLabel(days);
                      const isSynced = syncedRefSet.has(t.tenderRef.trim().toLowerCase());
                      return (
                        <tr
                          key={t.tenderRef}
                          onClick={() => setSelected(t)}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div className="font-mono font-semibold text-[#0B1D34]">
                              {t.tenderRef}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{t.portal}</div>
                          </td>
                          <td className="px-4 py-3 align-top max-w-sm">
                            <div className="font-semibold text-[#0B1D34] leading-snug">
                              {t.organization}
                            </div>
                            <div className="text-[11px] text-slate-600 line-clamp-2 mt-0.5">
                              {t.title}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap text-slate-600">
                            {t.city ? `${t.city}, ${t.state}` : t.state || '—'}
                          </td>
                          <td className="px-4 py-3 align-top text-right whitespace-nowrap font-mono tabular-nums text-[#0B1D34]">
                            {t.valueLabel}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            <div className="text-slate-700">{t.closesLabel}</div>
                            <div className={`text-[11px] mt-0.5 ${daysInfo.tone}`}>
                              {daysInfo.text}
                            </div>
                          </td>
                          <td className="px-4 py-3 align-top whitespace-nowrap">
                            {isSynced ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Synced
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">Pending sync</span>
                            )}
                          </td>
                          <td
                            className="px-4 py-3 align-top text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <a
                              href={t.portalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-secondary)] hover:underline"
                            >
                              Portal
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
              <span>
                Showing {filteredTenders.length} of {WATER_DIVISION_TENDERS.length} entries (open / pending bids from uploaded PDFs, not yet awarded results).
              </span>
              <span>Click any row to view details, draft intro mail, or create a task.</span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Portal Launchpad */}
      {activeTab === 'portals' && (
        <div className="space-y-4">
          <div className="bg-[#FFFDF8] border border-[#E7CFA0] rounded-xl p-4 flex items-start gap-3 text-xs text-slate-700">
            <ShieldCheck className="w-4 h-4 text-[var(--brand-accent-strong)] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-[#0B1D34]">
                Why portal logins stay outside this app
              </div>
              <p className="leading-relaxed">
                Government &amp; enterprise portals (GeM, CPPP/NIC, nProcure, KPPP, BPCL, BHEL, SAP Ariba) enforce OTP, CAPTCHA, 2FA, or hardware DSC tokens. Storing those passwords in Google Sheets or browser code creates serious security risk and cannot bypass interactive checks. Use the verified links below to sign in safely on each official portal, then export a CSV/PDF and drop it into the <strong>Import CSV</strong> tab.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {portalCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPortalCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  portalCategory === cat
                    ? 'bg-[#0B1D34] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPortals.map((portal) => (
              <div
                key={portal.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {portal.category}
                      </div>
                      <h3 className="text-sm font-bold text-[#0B1D34] mt-0.5">{portal.name}</h3>
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-slate-500 shrink-0">
                      {portal.shortCode}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{portal.valveRelevance}</p>
                  <div className="text-[11px] text-slate-500 space-y-0.5 pt-1 border-t border-slate-100">
                    <div>
                      <span className="font-semibold text-slate-700">Auth:</span> {portal.authMethod}
                    </div>
                    <div>{portal.autoRefreshNote}</div>
                  </div>
                </div>
                <a
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1D34]"
                >
                  Open Official Portal
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Import CSV */}
      {activeTab === 'import' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold text-[#0B1D34]">
              Import New Tender Exports (CSV)
            </h3>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Upload a CSV downloaded from GeM, CPPP/eProcure, or your internal tender aggregator. Matching columns (<code>Tender Ref / Bid No</code>, <code>Title</code>, <code>Buyer / Org</code>, <code>Qty</code>, <code>Value</code>, <code>Closes</code>) are parsed automatically, duplicates already in <code>Bid_Results</code> are skipped.
            </p>
          </div>

          {!permissions.canCreate ? (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
              Your current role ({userProfile.role}) has view-only access and cannot import new rows into Google Sheets.
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 rounded-xl p-8 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer text-center">
              <Upload className="w-6 h-6 text-slate-400" />
              <div className="text-xs font-semibold text-[#0B1D34]">
                {csvFileName ? csvFileName : 'Select a CSV file to preview'}
              </div>
              <div className="text-[11px] text-slate-500">
                UTF-8 CSV export (.csv) · Rows are previewed before writing to Sheets
              </div>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => handleCsvFile(e.target.files?.[0] || null)}
              />
            </label>
          )}

          {csvError && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              {csvError}
            </div>
          )}

          {csvRows.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  Parsed <strong>{csvRows.length}</strong> row(s):{' '}
                  <strong className="text-emerald-700">
                    {csvRows.filter((r) => !r.duplicate).length} new
                  </strong>
                  , {csvRows.filter((r) => r.duplicate).length} duplicate(s) skipped.
                </span>
                <button
                  type="button"
                  disabled={importingCsv || csvRows.every((r) => r.duplicate)}
                  onClick={() => void handleImportCsv()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {importingCsv
                    ? 'Importing...'
                    : `Import ${csvRows.filter((r) => !r.duplicate).length} New Row(s)`}
                </button>
              </div>
              <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-72">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Ref</th>
                      <th className="px-3 py-2 font-semibold">Customer</th>
                      <th className="px-3 py-2 font-semibold">Requirement</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {csvRows.slice(0, 50).map((row, idx) => (
                      <tr key={`${row.tenderRef}-${idx}`} className={row.duplicate ? 'opacity-50' : ''}>
                        <td className="px-3 py-2 font-mono">{row.tenderRef}</td>
                        <td className="px-3 py-2">{row.customer}</td>
                        <td className="px-3 py-2 max-w-sm truncate">{row.projectName}</td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {row.duplicate ? (
                            <span className="text-slate-500">Duplicate (skip)</span>
                          ) : (
                            <span className="text-emerald-700 font-medium">Ready</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Refresh & Schedule */}
      {activeTab === 'schedule' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B1D34]">
                  Daily Midnight Auto-Refresh
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Scheduled via Vercel Cron at 12:00 AM IST (18:30 UTC) daily.
                </p>
              </div>
              <Clock className="w-5 h-5 text-[var(--brand-accent-strong)] shrink-0" />
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-slate-500">Schedule</span>
                <span className="font-mono font-semibold text-[#0B1D34]">
                  {statusData?.cronExpression || '30 18 * * *'} (12:00 AM IST)
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-slate-500">Last Refresh</span>
                <span className="font-mono text-[#0B1D34]">
                  {statusData?.lastRefresh?.at
                    ? new Date(statusData.lastRefresh.at).toLocaleString('en-IN')
                    : 'Not yet recorded'}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-slate-500">Trigger Source</span>
                <span className="text-[#0B1D34]">
                  {statusData?.lastRefresh?.source || 'local'}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-slate-500">Next Scheduled Run</span>
                <span className="font-mono text-[#0B1D34]">
                  {statusData?.nextScheduledUtcIso
                    ? new Date(statusData.nextScheduledUtcIso).toLocaleString('en-IN')
                    : '12:00 AM IST'}
                </span>
              </div>
              <div className="py-2.5 flex justify-between gap-3">
                <span className="text-slate-500">Security Mode</span>
                <span className="text-emerald-700 font-medium text-right">
                  {statusData?.authMode || 'Safe Portal Launchpad'}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={refreshingStatus}
              onClick={() => void handleRefreshNow()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingStatus ? 'animate-spin' : ''}`} />
              Refresh Status &amp; Countdowns Now
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#0B1D34]">
              What Refreshes Automatically vs Manually
            </h3>
            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <li>
                <strong className="text-[#0B1D34]">Automatic at 12:00 AM IST:</strong> Recalculates active vs closed tender status, closing-soon (&le; 7 days) counts, and updates the server refresh timestamp via <code>/api/cron/tenders-refresh</code>.
              </li>
              <li>
                <strong className="text-[#0B1D34]">Manual Intake (Safe &amp; Reliable):</strong> Because GeM, NIC, nProcure, KPPP, BPCL, and SAP Ariba require OTP, CAPTCHA, or DSC login, new tender lists should be exported after sign-in and uploaded via the <strong>Import CSV</strong> tab.
              </li>
              <li>
                <strong className="text-[#0B1D34]">Sheet Sync:</strong> Clicking <strong>Sync Missing to Sheet</strong> writes all un-synced PDF rows to the <code>Bid_Results</code> worksheet with zero duplicates.
              </li>
            </ul>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                Uploaded Source PDFs
              </div>
              {Object.values(SOURCE_TENDER_PDFS).map((pdf) => (
                <a
                  key={pdf.path}
                  href={pdf.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-[#0B1D34]"
                >
                  <span className="inline-flex items-center gap-2 truncate">
                    <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{pdf.label}</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Detail Slide-Over Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-[#071426]/45 flex justify-end"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="font-mono text-xs font-semibold text-slate-500">
                  {selected.tenderRef} · {selected.portal}
                </div>
                <h2 className="text-base font-bold text-[#0B1D34] mt-1 leading-snug">
                  {selected.organization}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-xs">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                  Requirement Description
                </div>
                <p className="text-slate-800 leading-relaxed">{selected.title}</p>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <DetailItem label="Source" value={selected.sourceType} />
                <DetailItem label="Tier" value={selected.tier} />
                <DetailItem label="Ministry / Dept" value={selected.ministryOrDept || '—'} />
                <DetailItem label="Category" value={selected.category || '—'} />
                <DetailItem
                  label="Location"
                  value={selected.city ? `${selected.city}, ${selected.state}` : selected.state || '—'}
                />
                <DetailItem label="Quantity" value={selected.quantity || '—'} />
                <DetailItem label="Disclosed Value Band" value={selected.valueLabel} />
                <DetailItem
                  label="Est. Numeric Value"
                  value={selected.estimatedValueCr !== null ? formatCr(selected.estimatedValueCr) : 'Not disclosed'}
                />
                <DetailItem label="Closing Date" value={selected.closesLabel} />
                <DetailItem label="First Seen" value={selected.firstSeen || '—'} />
              </div>

              <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-500">
                Source file: <span className="font-mono">{selected.sourcePdf}</span>. This entry is an open / pending tender notice from the uploaded PDF — update its outcome in <strong>Bid &amp; Competitors</strong> once awarded.
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center gap-2">
              <a
                href={selected.portalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold"
              >
                Open Official Portal
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              {permissions.canCreate &&
                !syncedRefSet.has(selected.tenderRef.trim().toLowerCase()) && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleSyncOne(selected)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0B1D34] cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Sync to Sheet
                  </button>
                )}
              {permissions.canCreate && (
                <button
                  type="button"
                  onClick={() => void handleCreateFollowUpTask(selected)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0B1D34] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Follow-Up Task
                </button>
              )}
              {onOpenIntroMail && (
                <button
                  type="button"
                  onClick={() => {
                    const item = selected;
                    setSelected(null);
                    onOpenIntroMail({
                      companyName: item.organization,
                      entityType: 'Strategic Account',
                      templateId: 'project_followup',
                      customNote: `Regarding tender ${item.tenderRef} (${item.portal}): ${item.title.slice(0, 140)}`,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[#0B1D34] cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Intro Mail
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const KpiTile: React.FC<{
  label: string;
  value: string;
  sub: string;
  highlight?: boolean;
}> = ({ label, value, sub, highlight }) => (
  <div
    className={`rounded-xl border px-4 py-3.5 ${
      highlight ? 'bg-[#FFFDF8] border-[#E7CFA0]' : 'bg-white border-slate-200'
    }`}
  >
    <div className="text-[11px] text-slate-500 font-medium">{label}</div>
    <div className="font-display text-lg font-bold text-[#0B1D34] tabular-nums mt-0.5">
      {value}
    </div>
    <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>
  </div>
);

const DetailItem: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</div>
    <div className="text-slate-800 font-medium mt-0.5 break-words">{value}</div>
  </div>
);
