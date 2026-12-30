import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useMis } from '../context/MisContext';
import {
  calcProjectOpportunities,
  formatCr,
  formatShortDate,
  getAssumptions,
  isActivityOverdue,
  isProjectCounted,
} from '../shared/calculations';

export const DashboardView: React.FC = () => {
  const { db, setRoute, getMasterList, branding } = useMis();
  const chartColors = useMemo(
    () => [
      branding.primaryColor,
      branding.secondaryColor,
      branding.accentStrongColor,
      '#2A7A68',
      '#526B87',
      '#8A9BB0',
    ],
    [branding.primaryColor, branding.secondaryColor, branding.accentStrongColor]
  );
  const [sectorFilter, setSectorFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');

  const assumptions = useMemo(() => getAssumptions(db.Assumptions), [db.Assumptions]);

  const states = useMemo(() => {
    const s = new Set<string>();
    db.Projects.forEach((p) =>
      (p.state || '')
        .split('/')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((st) => s.add(st))
    );
    return Array.from(s).sort();
  }, [db.Projects]);

  const statuses = useMemo(
    () => Array.from(new Set(db.Projects.map((p) => p.projectStage).filter(Boolean))).sort(),
    [db.Projects]
  );

  const owners = useMemo(
    () =>
      Array.from(
        new Set(
          [
            ...db.Projects.map((p) => p.assignedEngineer),
            ...db.Activities.map((a) => a.assignedEmployee),
            ...db.Travel_Plans.map((t) => t.assignedEmployee),
          ].filter((x) => x && x !== 'Pending')
        )
      ).sort(),
    [db.Activities, db.Projects, db.Travel_Plans]
  );

  const filteredProjects = useMemo(() => {
    return db.Projects.filter((p) => {
      if (!isProjectCounted(p)) return false;
      if (sectorFilter && p.sector !== sectorFilter) return false;
      if (stateFilter && !(p.state || '').includes(stateFilter)) return false;
      if (statusFilter && p.projectStage !== statusFilter) return false;
      if (ownerFilter && p.assignedEngineer !== ownerFilter) return false;
      return true;
    });
  }, [db.Projects, sectorFilter, stateFilter, statusFilter, ownerFilter]);

  const metrics = useMemo(() => {
    let pipelineCr = 0;
    let valveCr = 0;
    let vtiTargetCr = 0;
    const bySector = new Map<string, { sector: string; pipelineCr: number; valveCr: number; targetCr: number; count: number }>();
    const byState = new Map<string, { state: string; pipelineCr: number; count: number }>();
    const byStage = new Map<string, { name: string; value: number }>();

    for (const p of filteredProjects) {
      const calc = calcProjectOpportunities(p, assumptions);
      const val = p.projectValueCr || 0;
      const v = calc.valveOpportunityCr || 0;
      const t = calc.vtiTargetCr || 0;
      pipelineCr += val;
      valveCr += v;
      vtiTargetCr += t;

      const sKey = p.sector || 'Other';
      const sEntry = bySector.get(sKey) || { sector: sKey, pipelineCr: 0, valveCr: 0, targetCr: 0, count: 0 };
      sEntry.pipelineCr += val;
      sEntry.valveCr += v;
      sEntry.targetCr += t;
      sEntry.count += 1;
      bySector.set(sKey, sEntry);

      const stParts = (p.state || 'Not stated').split('/').map((x) => x.trim()).filter(Boolean);
      for (const st of stParts) {
        const stEntry = byState.get(st) || { state: st, pipelineCr: 0, count: 0 };
        stEntry.pipelineCr += val / stParts.length;
        stEntry.count += 1;
        byState.set(st, stEntry);
      }

      const stg = p.projectStage || 'Other';
      const stgEntry = byStage.get(stg) || { name: stg, value: 0 };
      stgEntry.value += 1;
      byStage.set(stg, stgEntry);
    }

    const totalDealerTarget = db.Dealers.reduce((a, d) => a + (d.annualTargetCr || 0), 0);
    const totalDealerSales = db.Dealers.reduce((a, d) => a + (d.actualSalesCr || 0), 0);
    const appointedProspects = db.Prospects.filter((p) => /appointed/i.test(p.status)).length;
    const overdue = db.Activities.filter((a) => isActivityOverdue(a));
    const pending = db.Activities.filter(
      (a) => a.status === 'Pending' || a.status === 'In Progress'
    );
    const today = new Date().toISOString().slice(0, 10);
    const upcomingVisits = db.Travel_Plans.filter(
      (v) => v.status === 'Planned' && (!v.plannedDate || v.plannedDate.slice(0, 10) >= today)
    );

    const salesEngMap = new Map<string, { engineer: string; visits: number; activities: number; reports: number }>();
    db.Travel_Plans.forEach((t) => {
      const k = t.assignedEmployee || 'Unassigned';
      const e = salesEngMap.get(k) || { engineer: k, visits: 0, activities: 0, reports: 0 };
      e.visits += 1;
      salesEngMap.set(k, e);
    });
    db.Activities.forEach((a) => {
      const k = a.assignedEmployee || 'Unassigned';
      const e = salesEngMap.get(k) || { engineer: k, visits: 0, activities: 0, reports: 0 };
      e.activities += 1;
      salesEngMap.set(k, e);
    });
    db.Visit_Reports.forEach((r) => {
      const k = r.responsiblePerson || 'Unassigned';
      const e = salesEngMap.get(k) || { engineer: k, visits: 0, activities: 0, reports: 0 };
      e.reports += 1;
      salesEngMap.set(k, e);
    });

    const monthlyMap = new Map<string, { period: string; visits: number; bids: number; reports: number }>();
    db.Travel_Plans.forEach((v) => {
      const m = (v.plannedDate || '').slice(0, 7);
      if (!m) return;
      const cur = monthlyMap.get(m) || { period: m, visits: 0, bids: 0, reports: 0 };
      cur.visits += 1;
      monthlyMap.set(m, cur);
    });
    db.Bid_Results.forEach((b) => {
      const m = (b.bidDate || '').slice(0, 7);
      if (!m) return;
      const cur = monthlyMap.get(m) || { period: m, visits: 0, bids: 0, reports: 0 };
      cur.bids += 1;
      monthlyMap.set(m, cur);
    });
    db.Visit_Reports.forEach((r) => {
      const m = (r.visitDate || '').slice(0, 7);
      if (!m) return;
      const cur = monthlyMap.get(m) || { period: m, visits: 0, bids: 0, reports: 0 };
      cur.reports += 1;
      monthlyMap.set(m, cur);
    });

    return {
      pipelineCr,
      valveCr,
      vtiTargetCr,
      sectorData: Array.from(bySector.values()).sort((a, b) => b.targetCr - a.targetCr),
      stateData: Array.from(byState.values())
        .sort((a, b) => b.pipelineCr - a.pipelineCr)
        .slice(0, 10),
      stageData: Array.from(byStage.values()).sort((a, b) => b.value - a.value),
      totalDealerTarget,
      totalDealerSales,
      appointedProspects,
      overdue,
      pending,
      upcomingVisits,
      salesEngActivity: Array.from(salesEngMap.values()).slice(0, 8),
      monthlyData: Array.from(monthlyMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
    };
  }, [db.Activities, db.Bid_Results, db.Dealers, db.Prospects, db.Travel_Plans, db.Visit_Reports, filteredProjects, assumptions]);

  const sectors = getMasterList('Sector', ['Water', 'Oil & Gas', 'Steel', 'Power', 'Marine', 'Chemical & Other']);

  return (
    <div className="space-y-6">
      {/* Corporate Hero Summary Strip */}
      <div className="bg-[var(--brand-primary)] text-white rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-accent)]">
            Management Information System · {assumptions.fiscalYear}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mt-2 [text-wrap:balance]">
            India Market Development &amp; Dealership Overview
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
            Calculated live from Google Sheets registers using screening assumptions:{' '}
            <span className="font-mono text-white">{assumptions.valveSharePct}%</span> valve
            share and{' '}
            <span className="font-mono text-white">{assumptions.vtiTargetPct}%</span> VTI
            target share.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setRoute('network_map')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-accent-strong)] text-[var(--brand-primary)] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            India Coverage Map
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRoute('projects')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/25 text-white hover:bg-white/10 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Open Project Pipeline
          </button>
        </div>
      </div>

      {/* Live Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
        <span className="text-xs font-semibold text-slate-500 px-1">Filters:</span>
        <select
          value={sectorFilter}
          onChange={(e) => setSectorFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="">All Sectors</option>
          {sectors.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="">All States</option>
          {states.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
        >
          <option value="">All Project Stages</option>
          {statuses.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        {owners.length > 0 && (
          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
          >
            <option value="">All Sales Engineers</option>
            {owners.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        )}
        {(sectorFilter || stateFilter || statusFilter || ownerFilter) && (
          <button
            type="button"
            onClick={() => {
              setSectorFilter('');
              setStateFilter('');
              setStatusFilter('');
              setOwnerFilter('');
            }}
            className="text-xs font-medium text-[#112B4A] hover:underline px-2 cursor-pointer"
          >
            Reset
          </button>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Project Pipeline"
          value={formatCr(metrics.pipelineCr)}
          sub={`${filteredProjects.length} counted projects (duplicates excluded)`}
        />
        <KpiCard
          label="Estimated Valve Opportunity"
          value={formatCr(metrics.valveCr)}
          sub={`${assumptions.valveSharePct}% screening heuristic`}
        />
        <KpiCard
          label="VTI Target Opportunity"
          value={formatCr(metrics.vtiTargetCr)}
          sub={`${assumptions.vtiTargetPct}% of estimated valve opportunity`}
          accent
        />
        <KpiCard
          label="Dealer Network"
          value={`${db.Dealers.length} Existing`}
          sub={`${db.Prospects.length} prospects · ${metrics.appointedProspects} appointed`}
        />
      </div>

      {/* Secondary Operational KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Strategic Accounts"
          value={String(db.Strategic_Accounts.length)}
          sub={`${db.Contractor_Orders.length} contractor orders tracked`}
          compact
        />
        <KpiCard
          label="Upcoming Visits"
          value={String(metrics.upcomingVisits.length)}
          sub={`${db.Visit_Reports.length} visit reports logged`}
          compact
        />
        <KpiCard
          label="Pending Follow-Ups"
          value={String(metrics.pending.length)}
          sub={`${metrics.overdue.length} overdue activities`}
          compact
        />
        <KpiCard
          label="Dealer Sales vs Target"
          value={formatCr(metrics.totalDealerSales)}
          sub={`Annual target ${formatCr(metrics.totalDealerTarget)}`}
          compact
        />
      </div>

      {/* Charts Row 1: Sector Opportunity & Stage Mix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1D34]">
                Sector-Wise VTI Target Opportunity (₹ Cr)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Calculated dynamically from active project values
              </p>
            </div>
          </div>
          {metrics.sectorData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              No projects match the current filters.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.sectorData} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="sector" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      formatCr(Number(value)),
                      String(name),
                    ]}
                  />
                  <Bar dataKey="targetCr" name="VTI Target (₹ Cr)" fill={branding.primaryColor} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="valveCr" name="Est. Valve Opp. (₹ Cr)" fill={branding.accentStrongColor} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0B1D34]">Projects by Stage</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">Count of active pipeline records</p>
          {metrics.stageData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              No project stages to display.
            </div>
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={metrics.stageData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {metrics.stageData.map((_, idx) => (
                        <Cell key={idx} fill={chartColors[idx % chartColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {metrics.stageData.slice(0, 5).map((s, idx) => (
                  <div key={s.name} className="flex items-center justify-between gap-2">
                    <span className="truncate text-slate-600 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: chartColors[idx % chartColors.length] }}
                      />
                      {s.name}
                    </span>
                    <span className="font-mono font-semibold text-[var(--brand-primary)] tabular-nums">
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Charts Row 2: Top States & Existing Dealer Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1D34]">
                Top States by Project Pipeline (₹ Cr)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Multi-state corridors split evenly across listed states
              </p>
            </div>
          </div>
          {metrics.stateData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              No state data for current filters.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={metrics.stateData}
                  layout="vertical"
                  margin={{ top: 0, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    type="category"
                    dataKey="state"
                    width={105}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip formatter={(val: unknown) => formatCr(Number(val))} />
                  <Bar dataKey="pipelineCr" name="Pipeline (₹ Cr)" fill={branding.secondaryColor} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Dealer Performance & Status Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1D34]">Existing Dealer Register</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Territory assignments and reported performance
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRoute('dealers')}
              className="text-xs font-semibold text-[#112B4A] hover:underline cursor-pointer"
            >
              Manage →
            </button>
          </div>
          {db.Dealers.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-8">
              No dealers registered yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {db.Dealers.slice(0, 6).map((d) => (
                <div key={d.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0B1D34] truncate">
                      {d.companyName}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {d.territory} · {d.status}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-[#0B1D34] font-semibold">
                      {formatCr(d.actualSalesCr)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Target {formatCr(d.annualTargetCr)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Activity & Monthly Execution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#0B1D34]">Overdue &amp; Upcoming</h3>
            <button
              type="button"
              onClick={() => setRoute('activities')}
              className="text-xs font-semibold text-[#112B4A] hover:underline cursor-pointer"
            >
              View all
            </button>
          </div>
          {metrics.overdue.length === 0 && metrics.upcomingVisits.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              No overdue activities or upcoming visits logged yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {metrics.overdue.slice(0, 4).map((a) => (
                <div key={a.id} className="py-2.5">
                  <div className="font-semibold text-red-700 truncate">{a.description}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Overdue · {formatShortDate(a.dueDate)} · {a.assignedEmployee || 'Unassigned'}
                  </div>
                </div>
              ))}
              {metrics.upcomingVisits.slice(0, 4).map((v) => (
                <div key={v.id} className="py-2.5">
                  <div className="font-semibold text-[#0B1D34] truncate">{v.entityName}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Visit · {formatShortDate(v.plannedDate)} · {v.city}, {v.state}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0B1D34] mb-3">
            Sales Engineer Activity
          </h3>
          {metrics.salesEngActivity.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              Log travel plans, visit reports, or follow-ups to populate engineer metrics.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {metrics.salesEngActivity.map((e) => (
                <div key={e.engineer} className="py-2.5 flex items-center justify-between gap-3">
                  <span className="font-medium text-slate-800 truncate">{e.engineer}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                    {e.visits}v · {e.reports}r · {e.activities}t
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-[#0B1D34] mb-3">
            Monthly BD Activity Trend
          </h3>
          {metrics.monthlyData.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              Add dated travel plans, visit reports, or bid results to view monthly performance.
            </div>
          ) : (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="period" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="visits" name="Visits" fill={branding.primaryColor} />
                  <Bar dataKey="reports" name="Reports" fill={branding.accentStrongColor} />
                  <Bar dataKey="bids" name="Bids" fill="#2A7A68" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const KpiCard: React.FC<{
  label: string;
  value: string;
  sub: string;
  accent?: boolean;
  compact?: boolean;
}> = ({ label, value, sub, accent, compact }) => (
  <div
    className={`rounded-xl border ${
      accent
        ? 'bg-[#FFFDF8] border-[#E7CFA0]'
        : 'bg-white border-slate-200'
    } ${compact ? 'p-4' : 'p-5'}`}
  >
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div
      className={`font-display font-bold text-[var(--brand-primary)] tabular-nums mt-1.5 ${
        compact ? 'text-xl' : 'text-2xl'
      }`}
    >
      {value}
    </div>
    <div className="text-[11px] text-slate-500 mt-1 leading-snug">{sub}</div>
  </div>
);
