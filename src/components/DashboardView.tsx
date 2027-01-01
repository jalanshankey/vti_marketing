import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useMis } from '../context/MisContext';
import {
  formatCr,
  formatShortDate,
  getAssumptions,
  isActivityOverdue,
} from '../shared/calculations';
import { MorningTenderRoster } from './MorningTenderRoster';

export const DashboardView: React.FC = () => {
  const { db, setRoute, branding } = useMis();
  const assumptions = useMemo(() => getAssumptions(db.Assumptions), [db.Assumptions]);

  const metrics = useMemo(() => {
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
      totalDealerTarget,
      totalDealerSales,
      appointedProspects,
      overdue,
      pending,
      upcomingVisits,
      salesEngActivity: Array.from(salesEngMap.values()).slice(0, 8),
      monthlyData: Array.from(monthlyMap.values()).sort((a, b) => a.period.localeCompare(b.period)),
    };
  }, [db.Activities, db.Bid_Results, db.Dealers, db.Prospects, db.Travel_Plans, db.Visit_Reports]);

  return (
    <div className="space-y-6">
      {/* Corporate Hero Summary Strip */}
      <div className="bg-[var(--brand-primary)] text-white rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-accent)]">
            Daily Operations Briefing · {assumptions.fiscalYear}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold mt-2 [text-wrap:balance]">
            VTI Market Development Command Center
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-2 leading-relaxed">
            Focus on today&apos;s closing tenders, field follow-ups, and active channel partners. Detailed project pipeline and target opportunity figures live under the{' '}
            <button
              type="button"
              onClick={() => setRoute('projects')}
              className="underline text-white hover:text-[var(--brand-accent)] cursor-pointer font-medium"
            >
              Project Pipeline
            </button>{' '}
            tab.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setRoute('tenders')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--brand-accent)] hover:bg-[var(--brand-accent-strong)] text-[var(--brand-primary)] text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Open Live Tenders
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRoute('dealers')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/25 text-white hover:bg-white/10 text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            Dealer Network
          </button>
        </div>
      </div>

      {/* Operational KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Dealer Network"
          value={`${db.Dealers.length} Existing`}
          sub={`${db.Prospects.length} prospects · ${metrics.appointedProspects} appointed`}
        />
        <KpiCard
          label="Strategic Accounts"
          value={String(db.Strategic_Accounts.length)}
          sub={`${db.Contractor_Orders.length} contractor orders tracked`}
        />
        <KpiCard
          label="Upcoming Visits"
          value={String(metrics.upcomingVisits.length)}
          sub={`${db.Visit_Reports.length} visit reports logged`}
        />
        <KpiCard
          label="Pending Follow-Ups"
          value={String(metrics.pending.length)}
          sub={`${metrics.overdue.length} overdue activities`}
          accent={metrics.overdue.length > 0}
        />
      </div>

      {/* Morning Roster: Bids Closing Within 3 & 7 Days */}
      <MorningTenderRoster compact />

      {/* Operational Row: Overdue/Upcoming & Existing Dealer Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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

        {/* Dealer Performance & Status Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B1D34]">Existing Dealer Register</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Sales {formatCr(metrics.totalDealerSales)} vs target {formatCr(metrics.totalDealerTarget)}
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

      {/* Bottom Row: Team Execution & Monthly Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
}> = ({ label, value, sub, accent }) => (
  <div
    className={`rounded-xl border p-4 sm:p-5 ${
      accent ? 'bg-[#FFFDF8] border-[#E7CFA0]' : 'bg-white border-slate-200'
    }`}
  >
    <div className="text-xs font-medium text-slate-500">{label}</div>
    <div className="font-display text-xl sm:text-2xl font-bold text-[var(--brand-primary)] tabular-nums mt-1.5">
      {value}
    </div>
    <div className="text-[11px] text-slate-500 mt-1 leading-snug">{sub}</div>
  </div>
);
