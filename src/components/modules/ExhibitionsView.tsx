import React, { useMemo, useState } from 'react';
import {
  Building2,
  CalendarPlus,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useMis } from '../../context/MisContext';
import { exportToCsv, exportToExcel } from '../../lib/exportUtils';
import {
  EXHIBITION_GEOGRAPHIES,
  EXHIBITION_MARKETS,
  EXHIBITION_SIZE_TIERS,
  VTI_EXHIBITIONS,
  type ExhibitionPriority,
  type ValveExhibition,
} from '../../shared/vtiExhibitions';
import type { IntroMailPrefill } from '../IntroMailComposer';

type SortOption = 'priority' | 'size_desc' | 'visitors_desc' | 'name_asc';

const PRIORITY_RANK: Record<ExhibitionPriority, number> = {
  'High Priority': 0,
  Strategic: 1,
  Selective: 2,
};

function priorityTextClass(p: ExhibitionPriority): string {
  if (p === 'High Priority') return 'text-emerald-700 font-semibold';
  if (p === 'Strategic') return 'text-[var(--brand-accent-strong)] font-semibold';
  return 'text-slate-500 font-medium';
}

export const ExhibitionsView: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const { permissions, userProfile, createRecord, notify, setRoute } = useMis();

  const [search, setSearch] = useState('');
  const [market, setMarket] = useState('All');
  const [segment, setSegment] = useState('All');
  const [geography, setGeography] = useState('All');
  const [sizeTier, setSizeTier] = useState('All');
  const [priority, setPriority] = useState('All');
  const [sortBy, setSortBy] = useState<SortOption>('priority');
  const [layout, setLayout] = useState<'table' | 'cards'>('table');
  const [selected, setSelected] = useState<ValveExhibition | null>(null);
  const [addingTaskId, setAddingTaskId] = useState<string | null>(null);

  const allSegments = useMemo(() => {
    const s = new Set<string>();
    VTI_EXHIBITIONS.forEach((e) => e.segments.forEach((seg) => s.add(seg)));
    return Array.from(s).sort();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = VTI_EXHIBITIONS.filter((ex) => {
      if (market !== 'All' && ex.market !== market) return false;
      if (segment !== 'All' && !ex.segments.includes(segment)) return false;
      if (geography !== 'All' && ex.geography !== geography) return false;
      if (sizeTier !== 'All' && ex.sizeTier !== sizeTier) return false;
      if (priority !== 'All' && ex.priority !== priority) return false;
      if (!q) return true;
      return [
        ex.name,
        ex.city,
        ex.country,
        ex.venue,
        ex.organizer,
        ex.market,
        ex.segments.join(' '),
        ex.participants.join(' '),
        ex.successSummary,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    list.sort((a, b) => {
      if (sortBy === 'priority') {
        const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (diff !== 0) return diff;
        return b.exhibitorsNumeric - a.exhibitorsNumeric;
      }
      if (sortBy === 'size_desc') return b.exhibitorsNumeric - a.exhibitorsNumeric;
      if (sortBy === 'visitors_desc') return b.visitorsNumeric - a.visitorsNumeric;
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [geography, market, priority, search, segment, sizeTier, sortBy]);

  const stats = useMemo(() => {
    const highPriority = VTI_EXHIBITIONS.filter((e) => e.priority === 'High Priority').length;
    const indiaCount = VTI_EXHIBITIONS.filter((e) => e.geography === 'India').length;
    const intlCount = VTI_EXHIBITIONS.length - indiaCount;
    return {
      total: VTI_EXHIBITIONS.length,
      highPriority,
      indiaCount,
      intlCount,
    };
  }, []);

  const geoCounts = useMemo(() => {
    return EXHIBITION_GEOGRAPHIES.map((g) => ({
      label: g,
      count: filtered.filter((e) => e.geography === g).length,
    }));
  }, [filtered]);

  const sizeCounts = useMemo(() => {
    return EXHIBITION_SIZE_TIERS.map((s) => ({
      label: s.replace(' Exhibitors', ''),
      raw: s,
      count: filtered.filter((e) => e.sizeTier === s).length,
    }));
  }, [filtered]);

  const hasActiveFilters =
    search.trim() !== '' ||
    market !== 'All' ||
    segment !== 'All' ||
    geography !== 'All' ||
    sizeTier !== 'All' ||
    priority !== 'All';

  const clearFilters = () => {
    setSearch('');
    setMarket('All');
    setSegment('All');
    setGeography('All');
    setSizeTier('All');
    setPriority('All');
  };

  const handleExport = (format: 'csv' | 'xlsx') => {
    const headers = [
      'ID',
      'Exhibition',
      'Market',
      'Segments',
      'Geography',
      'City / Country',
      'Size Tier',
      'Exhibitors',
      'Visitors',
      'Latest Edition',
      'Next Edition',
      'VTI Priority',
      'Key Participants',
      'Success Summary',
      'Website',
    ];
    const rows = filtered.map((e) => [
      e.id,
      e.name,
      e.market,
      e.segments.join('; '),
      e.geography,
      `${e.city}, ${e.country}`,
      e.sizeTier,
      e.exhibitorsLabel,
      e.visitorsLabel,
      e.latestEdition,
      e.nextEdition,
      e.priority,
      e.participants.join('; '),
      e.successSummary,
      e.website,
    ]);
    if (format === 'csv') exportToCsv('VTI_Valve_Exhibitions_Research', headers, rows);
    else exportToExcel('VTI_Valve_Exhibitions_Research', 'Exhibitions', headers, rows);
  };

  const handleAddPlanningTask = async (ex: ValveExhibition) => {
    if (!permissions.canCreate || addingTaskId) return;
    setAddingTaskId(ex.id);
    try {
      const due = new Date();
      due.setDate(due.getDate() + 14);
      const dueIso = due.toISOString().slice(0, 10);
      await createRecord(
        'Activities',
        {
          description: `Evaluate booth / participation plan for ${ex.name} (${ex.city})`,
          linkedEntityType: 'Exhibition',
          linkedEntityName: ex.name,
          assignedEmployee: userProfile.displayName,
          priority: ex.priority === 'High Priority' ? 'High' : 'Medium',
          dueDate: dueIso,
          status: 'Pending',
          completionDate: '',
          remarks: `Next Edition: ${ex.nextEdition} | Scale: ${ex.exhibitorsLabel} | Website: ${ex.website}`,
        },
        true
      );
      notify(`Planning task added to Activity Tracker for ${ex.name}.`, 'success');
    } finally {
      setAddingTaskId(null);
    }
  };

  const triggerIntroMail = (ex: ValveExhibition) => {
    const prefill: IntroMailPrefill = {
      companyName: ex.name,
      entityType: 'Exhibition Outreach',
      templateId: ex.recommendedTemplate,
      customNote: `Following up in connection with ${ex.name} (${ex.city}, ${ex.country} — ${ex.nextEdition}). We would be delighted to meet your team and discuss valve packages and vendor registration.`,
    };
    if (onOpenIntroMail) {
      onOpenIntroMail(prefill);
    } else {
      setRoute('intro_mail');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--brand-primary)]">
            Valve Exhibitions Directory &amp; Research
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Global &amp; Indian exhibitions categorized by market, sector segment, geography, and show size—with researched participants and post-show outcomes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {permissions.canExport && (
            <>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                CSV
              </button>
            </>
          )}
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setLayout('table')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                layout === 'table' ? 'bg-[var(--brand-primary)] text-white' : 'text-slate-600'
              }`}
              title="Table view"
            >
              <List className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setLayout('cards')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                layout === 'cards' ? 'bg-[var(--brand-primary)] text-white' : 'text-slate-600'
              }`}
              title="Cards view"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cards
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile label="Tracked Exhibitions" value={String(stats.total)} sub="Verified industry events" />
        <StatTile label="High Priority for VTI" value={String(stats.highPriority)} sub="Direct valve / core PSU fit" />
        <StatTile label="India Shows" value={String(stats.indiaCount)} sub="Mumbai, Delhi, Goa, Hyd." />
        <StatTile label="International Shows" value={String(stats.intlCount)} sub="GCC, Europe, Americas, APAC" />
      </div>

      {/* Distribution Summary Strip (Clickable quick filters) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            By Geography:
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {geoCounts.map((g) => (
              <button
                key={g.label}
                type="button"
                onClick={() => setGeography((cur) => (cur === g.label ? 'All' : g.label))}
                className={`cursor-pointer tabular-nums hover:underline ${
                  geography === g.label
                    ? 'font-bold text-[var(--brand-primary)] underline'
                    : 'text-slate-600'
                }`}
              >
                {g.label} <span className="font-mono text-slate-400">({g.count})</span>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            By Size:
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {sizeCounts.map((s) => (
              <button
                key={s.raw}
                type="button"
                onClick={() => setSizeTier((cur) => (cur === s.raw ? 'All' : s.raw))}
                className={`cursor-pointer tabular-nums hover:underline ${
                  sizeTier === s.raw
                    ? 'font-bold text-[var(--brand-primary)] underline'
                    : 'text-slate-600'
                }`}
              >
                {s.label} <span className="font-mono text-slate-400">({s.count})</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
          <div className="relative lg:col-span-4">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search show, city, organizer, or participating company..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
          </div>
          <select
            value={market}
            onChange={(e) => setMarket(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="All">All Markets</option>
            {EXHIBITION_MARKETS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={segment}
            onChange={(e) => setSegment(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="All">All Segments</option>
            {allSegments.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={geography}
            onChange={(e) => setGeography(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="All">All Regions</option>
            {EXHIBITION_GEOGRAPHIES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="lg:col-span-2 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="All">All Priorities</option>
            <option value="High Priority">High Priority</option>
            <option value="Strategic">Strategic</option>
            <option value="Selective">Selective</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={sizeTier}
              onChange={(e) => setSizeTier(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="All">All Show Sizes</option>
              {EXHIBITION_SIZE_TIERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="priority">Sort: VTI Priority</option>
              <option value="size_desc">Sort: Exhibitors (High → Low)</option>
              <option value="visitors_desc">Sort: Visitors (High → Low)</option>
              <option value="name_asc">Sort: Name (A → Z)</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-slate-600 hover:text-[var(--brand-primary)] underline cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
          <span className="text-[11px] text-slate-500 tabular-nums">
            Showing <strong className="text-[var(--brand-primary)]">{filtered.length}</strong> of{' '}
            {VTI_EXHIBITIONS.length} exhibitions
          </span>
        </div>
      </div>

      {/* Results View */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
          <div className="text-sm font-semibold text-slate-700">
            No exhibitions match your selected filters
          </div>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-3 px-4 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : layout === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Exhibition</th>
                  <th className="px-4 py-3">Market</th>
                  <th className="px-4 py-3">Geography</th>
                  <th className="px-4 py-3">Size &amp; Reach</th>
                  <th className="px-4 py-3">Next Edition</th>
                  <th className="px-4 py-3">VTI Fit</th>
                  <th className="px-4 py-3 text-right">Research</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filtered.map((ex) => (
                  <tr
                    key={ex.id}
                    onClick={() => setSelected(ex)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3 align-top max-w-xs">
                      <div className="font-semibold text-[var(--brand-primary)] leading-snug">
                        {ex.name}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {ex.segments.slice(0, 3).join(' · ')}
                        {ex.segments.length > 3 ? ` +${ex.segments.length - 3}` : ''}
                      </div>
                      {ex.vtiNote && (
                        <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                          {ex.vtiNote}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 align-top text-slate-700">{ex.market}</td>
                    <td className="px-4 py-3 align-top">
                      <div className="text-slate-800 font-medium">{ex.geography}</div>
                      <div className="text-[11px] text-slate-500">
                        {ex.city}, {ex.country}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top">
                      <div className="font-mono text-slate-800 tabular-nums">
                        {ex.exhibitorsLabel}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {ex.visitorsLabel}
                      </div>
                    </td>
                    <td className="px-4 py-3 align-top text-slate-700">
                      <div>{ex.nextEdition}</div>
                      <div className="text-[11px] text-slate-400">{ex.frequency}</div>
                    </td>
                    <td className={`px-4 py-3 align-top whitespace-nowrap ${priorityTextClass(ex.priority)}`}>
                      {ex.priority}
                    </td>
                    <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(ex);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold text-[var(--brand-primary)] cursor-pointer"
                      >
                        View Brief
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((ex) => (
            <div
              key={ex.id}
              onClick={() => setSelected(ex)}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors cursor-pointer"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 font-medium">{ex.market}</div>
                    <h3 className="text-sm font-bold text-[var(--brand-primary)] leading-snug mt-0.5">
                      {ex.name}
                    </h3>
                  </div>
                  <span className={`text-[11px] shrink-0 ${priorityTextClass(ex.priority)}`}>
                    {ex.priority}
                  </span>
                </div>
                <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {ex.city}, {ex.country}
                  </span>
                  <span className="text-slate-400">· {ex.geography}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-[11px]">
                  <div>
                    <div className="text-slate-400">Exhibitors</div>
                    <div className="font-mono font-semibold text-slate-800 mt-0.5 tabular-nums">
                      {ex.exhibitorsLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Visitors</div>
                    <div className="font-mono font-semibold text-slate-800 mt-0.5 tabular-nums">
                      {ex.visitorsLabel}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                  {ex.successSummary}
                </p>
                <div className="text-[11px] text-slate-500 pt-1">
                  <strong className="text-slate-700">Segments:</strong> {ex.segments.join(', ')}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100 text-[11px]">
                <span className="text-slate-500 truncate">{ex.nextEdition}</span>
                <span className="font-semibold text-[var(--brand-secondary)] shrink-0">
                  View Research →
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Research Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-50 bg-[#071426]/55 flex justify-end"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-white w-full max-w-2xl h-full shadow-2xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-slate-400">
                  {selected.id} · {selected.market} ·{' '}
                  <span className={priorityTextClass(selected.priority)}>{selected.priority}</span>
                </div>
                <h2 className="text-lg font-bold text-[var(--brand-primary)] mt-0.5 leading-snug">
                  {selected.name}
                </h2>
                <div className="text-xs text-slate-500 mt-1">
                  {selected.venue} · {selected.city}, {selected.country} ({selected.geography})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                aria-label="Close exhibition research"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {selected.vtiNote && (
                <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
                  {selected.vtiNote}
                </div>
              )}

              {/* Scale & Cycle Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Exhibitor Scale
                  </div>
                  <div className="font-mono font-semibold text-[var(--brand-primary)] tabular-nums">
                    {selected.exhibitorsLabel}
                  </div>
                  <div className="text-[11px] text-slate-500">{selected.sizeTier}</div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Attendance &amp; Footprint
                  </div>
                  <div className="font-mono font-semibold text-[var(--brand-primary)] tabular-nums">
                    {selected.visitorsLabel}
                  </div>
                  {selected.spaceSqm && (
                    <div className="text-[11px] text-slate-500">Floor space: {selected.spaceSqm}</div>
                  )}
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Edition Schedule
                  </div>
                  <div className="text-slate-800 font-medium">{selected.nextEdition}</div>
                  <div className="text-[11px] text-slate-500">
                    {selected.frequency} · Latest: {selected.latestEdition}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Organizer
                  </div>
                  <div className="text-slate-800 font-medium">{selected.organizer}</div>
                  <a
                    href={selected.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--brand-secondary)] hover:underline"
                  >
                    <Globe className="w-3 h-3" />
                    Official website
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Target Segments */}
              <section className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Target Segments Covered
                </h3>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selected.segments.join(' · ')}
                </p>
              </section>

              {/* Post-Show Success */}
              <section className="space-y-2 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Trophy className="w-4 h-4 text-[var(--brand-accent-strong)]" />
                  Post-Show Success &amp; Research Outcome
                </div>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {selected.successSummary}
                </p>
              </section>

              {/* Participating Organizations */}
              <section className="space-y-2.5 pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Users className="w-4 h-4 text-[var(--brand-secondary)]" />
                  Notable Participating Organizations &amp; Anchors
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 text-xs text-slate-700">
                  {selected.participants.map((org) => (
                    <li key={org} className="py-1.5 border-b border-slate-100 flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-secondary)] shrink-0 mt-1.5" />
                      <span>{org}</span>
                    </li>
                  ))}
                </ul>
              </section>

              {/* Why VTI Should Exhibit */}
              <section className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--brand-primary)]">
                  <Building2 className="w-4 h-4 text-[var(--brand-accent-strong)]" />
                  Why VTI Group Should Consider Participating
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selected.whyExhibitForVti}
                </p>
              </section>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {permissions.canCreate && (
                  <button
                    type="button"
                    disabled={addingTaskId === selected.id}
                    onClick={() => void handleAddPlanningTask(selected)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
                    {addingTaskId === selected.id ? 'Adding...' : 'Add Planning Task'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const ex = selected;
                    setSelected(null);
                    triggerIntroMail(ex);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-[var(--brand-primary)] cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Draft Pre-Show Mail
                </button>
              </div>
              <a
                href={selected.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
              >
                Official Site
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatTile: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => (
  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
    <div className="text-[11px] font-medium text-slate-500">{label}</div>
    <div className="text-xl font-bold text-[var(--brand-primary)] tabular-nums mt-0.5">{value}</div>
    <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
  </div>
);
