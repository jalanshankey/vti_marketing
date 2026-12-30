import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useMis } from '../../context/MisContext';
import { exportToCsv, exportToExcel } from '../../lib/exportUtils';
import {
  calcProjectOpportunities,
  computeDashboardTotals,
  getAssumptions,
  isProjectCounted,
} from '../../shared/calculations';

interface ReportSpec {
  id: string;
  title: string;
  description: string;
  build: () => { headers: string[]; rows: unknown[][] };
}

export const ReportsView: React.FC = () => {
  const { db, permissions, getMasterList } = useMis();
  const [sectorFilter, setSectorFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');

  const assumptions = useMemo(() => getAssumptions(db.Assumptions), [db.Assumptions]);
  const totals = useMemo(() => computeDashboardTotals(db), [db]);
  const sectors = getMasterList('Sector', ['Water', 'Oil & Gas', 'Steel', 'Power', 'Marine', 'Chemical & Other']);
  const states = getMasterList('State');

  const reports: ReportSpec[] = [
    {
      id: 'dealer_network',
      title: 'Dealer Network Report',
      description: 'All existing and appointed dealers with territory, contacts, and status.',
      build: () => ({
        headers: ['ID', 'Company', 'City', 'State', 'Territory', 'Contact', 'Mobile', 'Email', 'Status', 'Agreement', 'Owner', 'Remarks'],
        rows: db.Dealers.filter((d) => !stateFilter || d.state === stateFilter).map((d) => [
          d.id, d.companyName, d.city, d.state, d.territory, d.contactPerson, d.mobile, d.email, d.status, d.agreementType, d.relationshipOwner, d.remarks,
        ]),
      }),
    },
    {
      id: 'state_coverage',
      title: 'State-Wise Coverage Report',
      description: 'Aggregated count of dealers, prospects, projects, and pipeline value per state.',
      build: () => ({
        headers: ['State', 'Existing Dealers', 'Dealer Prospects', 'Counted Projects', 'Pipeline (₹ Cr)', 'Est. Valve Opp. (₹ Cr)'],
        rows: totals.stateBreakdown
          .filter((s) => !stateFilter || s.state === stateFilter)
          .map((s) => [s.state, s.dealers, s.prospects, s.projects, Number(s.pipelineCr.toFixed(2)), Number(s.valveOppCr.toFixed(2))]),
      }),
    },
    {
      id: 'dealer_performance',
      title: 'Dealer Performance Report',
      description: 'Annual sales target vs actual sales and open enquiry count by dealer.',
      build: () => ({
        headers: ['ID', 'Company', 'State', 'Territory', 'Annual Target (₹ Cr)', 'Actual Sales (₹ Cr)', 'Achievement %', 'Open Enquiries', 'Last Review'],
        rows: db.Dealers.filter((d) => !stateFilter || d.state === stateFilter).map((d) => [
          d.id,
          d.companyName,
          d.state,
          d.territory,
          d.annualTargetCr ?? '',
          d.actualSalesCr ?? '',
          d.annualTargetCr ? `${(((d.actualSalesCr || 0) / d.annualTargetCr) * 100).toFixed(1)}%` : '—',
          d.openEnquiries ?? '',
          d.lastReviewDate,
        ]),
      }),
    },
    {
      id: 'sector_opportunity',
      title: 'Sector-Wise Opportunity Report',
      description: 'Project value, estimated valve opportunity, and VTI target by industrial sector.',
      build: () => ({
        headers: ['Sector', 'Counted Projects', 'Pipeline Value (₹ Cr)', 'Est. Valve Opp. (₹ Cr)', 'VTI Target (₹ Cr)'],
        rows: totals.sectorBreakdown
          .filter((s) => !sectorFilter || s.sector === sectorFilter)
          .map((s) => [s.sector, s.count, Number(s.pipelineCr.toFixed(2)), Number(s.valveOppCr.toFixed(2)), Number(s.vtiTargetCr.toFixed(2))]),
      }),
    },
    {
      id: 'project_pipeline',
      title: 'Project Pipeline Report',
      description: 'Full register of projects with formula-calculated valve & VTI opportunities.',
      build: () => ({
        headers: ['ID', 'Project', 'Sector', 'State', 'Customer', 'EPC', 'Stage', 'Counted', 'Project Value (₹ Cr)', 'Est. Valve Opp. (₹ Cr)', 'VTI Target (₹ Cr)', 'Expected Completion', 'Remarks'],
        rows: db.Projects.filter(
          (p) => (!sectorFilter || p.sector === sectorFilter) && (!stateFilter || (p.state || '').includes(stateFilter))
        ).map((p) => {
          const c = calcProjectOpportunities(p, assumptions);
          return [
            p.id, p.projectName, p.sector, p.state, p.customer, p.epcContractor, p.projectStage,
            isProjectCounted(p) ? 'Y' : 'N', p.projectValueCr ?? '',
            c.valveOpportunityCr !== null ? Number(c.valveOpportunityCr.toFixed(3)) : '',
            c.vtiTargetCr !== null ? Number(c.vtiTargetCr.toFixed(3)) : '',
            p.expectedCompletion, p.remarks,
          ];
        }),
      }),
    },
    {
      id: 'strategic_accounts',
      title: 'Strategic Account Report',
      description: 'EPCs, consultants, contractors, technology providers, and PSU accounts.',
      build: () => ({
        headers: ['ID', 'Company', 'Type', 'Sector', 'State', 'Classification', 'Registration', 'Order Book (₹ Cr)', 'Owner', 'Opportunity Notes'],
        rows: db.Strategic_Accounts.filter(
          (a) => (!sectorFilter || (a.sector || '').includes(sectorFilter)) && (!stateFilter || a.state === stateFilter)
        ).map((a) => [
          a.id, a.companyName, a.accountType, a.sector, a.state, a.classification, a.registrationStatus, a.orderBookCr ?? '', a.relationshipOwner, a.opportunityNotes,
        ]),
      }),
    },
    {
      id: 'visit_reports',
      title: 'Customer Visit Report',
      description: 'Detailed meeting logs, requirements, competitor intel, and agreed action points.',
      build: () => ({
        headers: ['ID', 'Visit Date', 'Customer', 'Location', 'State', 'Linked Entity', 'Discussion', 'Technical Req.', 'Agreed Actions', 'Responsible', 'Follow-Up', 'Status'],
        rows: db.Visit_Reports.filter((v) => !stateFilter || v.state === stateFilter).map((v) => [
          v.id, v.visitDate, v.customer, v.location, v.state, v.linkedEntityId || v.linkedEntityType, v.discussionSummary, v.technicalRequirements, v.agreedActions, v.responsiblePerson, v.followUpDate, v.status,
        ]),
      }),
    },
    {
      id: 'travel_plan',
      title: 'Travel Plan Report',
      description: 'Planned vs completed market visits and travel expense summary.',
      build: () => ({
        headers: ['ID', 'Planned Date', 'City', 'State', 'Entity', 'Visit Type', 'Employee', 'Status', 'Actual Date', 'Est. Expense (₹)', 'Opportunity (₹ Cr)'],
        rows: db.Travel_Plans.filter((t) => !stateFilter || t.state === stateFilter).map((t) => [
          t.id, t.plannedDate, t.city, t.state, t.entityName, t.visitType, t.assignedEmployee, t.status, t.actualDate, t.estimatedExpenseInr ?? '', t.opportunityGeneratedCr ?? '',
        ]),
      }),
    },
    {
      id: 'sales_activity',
      title: 'Sales Activity Report',
      description: 'Central task tracker export with owners, priority, due dates, and completion status.',
      build: () => ({
        headers: ['ID', 'Description', 'Linked Entity', 'Assigned Employee', 'Priority', 'Due Date', 'Status', 'Completion Date', 'Remarks'],
        rows: db.Activities.map((a) => [
          a.id, a.description, a.linkedEntityName, a.assignedEmployee, a.priority, a.dueDate, a.status, a.completionDate, a.remarks,
        ]),
      }),
    },
    {
      id: 'bid_competitor',
      title: 'Bid & Competitor Analysis',
      description: 'Tender outcomes, VTI quoted values, winning bidders, winning prices, and loss reasons.',
      build: () => ({
        headers: ['ID', 'Tender Ref', 'Customer', 'Project', 'Est. Value (₹ Cr)', 'VTI Quote (₹ Cr)', 'Winner', 'Winning Price (₹ Cr)', 'Competitor', 'Result', 'Date', 'Reason'],
        rows: db.Bid_Results.map((b) => [
          b.id, b.tenderRef, b.customer, b.projectName, b.estimatedValueCr ?? '', b.vtiQuotedValueCr ?? '', b.winningBidder, b.winningPriceCr ?? '', b.competitor, b.result, b.bidDate, b.reason,
        ]),
      }),
    },
  ];

  const download = (rep: ReportSpec, fmt: 'xlsx' | 'csv') => {
    const { headers, rows } = rep.build();
    const fname = `VTI_${rep.id}_${new Date().toISOString().slice(0, 10)}`;
    if (fmt === 'xlsx') exportToExcel(fname, rep.title, headers, rows);
    else exportToCsv(fname, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1D34]">Reports &amp; Analytics Exports</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Generated live from your connected Google Sheets database. Filter before exporting.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All Sectors</option>
            {sectors.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="">All States</option>
            {states.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      {!permissions.canExport && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
          Your current role has read-only viewer permissions and report downloads are disabled. Contact an Administrator for export access.
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reports.map((rep) => {
          const previewCount = rep.build().rows.length;
          return (
            <div
              key={rep.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#0B1D34]">{rep.title}</h3>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                    {previewCount} rows
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{rep.description}</p>
              </div>
              <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={!permissions.canExport}
                  onClick={() => download(rep, 'xlsx')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1D34] hover:bg-[#112B4A] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[#D9A441]" />
                  Download Excel
                </button>
                <button
                  type="button"
                  disabled={!permissions.canExport}
                  onClick={() => download(rep, 'csv')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
