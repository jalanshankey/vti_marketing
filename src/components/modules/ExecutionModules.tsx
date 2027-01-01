import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileSpreadsheet } from 'lucide-react';
import { useMis } from '../../context/MisContext';
import {
  formatCr,
  formatInr,
  formatShortDate,
  isActivityOverdue,
} from '../../shared/calculations';
import {
  WATER_DIVISION_TENDERS,
  toBidResultPayload,
} from '../../shared/waterDivisionTenders';
import { CrudModuleView, type FieldDef } from '../CrudModuleView';
import type {
  ActivityRecord,
  BidResultRecord,
  ContractorOrderRecord,
  TravelPlanRecord,
  VisitReportRecord,
} from '../../shared/types';

export const ContractorOrdersModule: React.FC = () => {
  const { db, getMasterList } = useMis();
  const states = getMasterList('State');
  const sectors = getMasterList('Sector');

  const fields: FieldDef[] = [
    { name: 'contractorName', label: 'Contractor Name', type: 'text', required: true },
    { name: 'projectName', label: 'Project Name', type: 'text', required: true },
    { name: 'endCustomer', label: 'End Customer', type: 'text' },
    { name: 'location', label: 'Project Location', type: 'text' },
    { name: 'state', label: 'State', type: 'select', options: states },
    { name: 'sector', label: 'Sector', type: 'select', options: sectors },
    { name: 'totalOrderValueCr', label: 'Total Order Value (₹ Cr)', type: 'number' },
    { name: 'estValvePackageCr', label: 'Est. Valve Package Value (₹ Cr)', type: 'number' },
    { name: 'vtiOpportunityCr', label: 'VTI Opportunity (₹ Cr)', type: 'number' },
    { name: 'awardDate', label: 'Award Date', type: 'date' },
    { name: 'executionSchedule', label: 'Execution Schedule', type: 'text' },
    { name: 'projectStatus', label: 'Project Status', type: 'select', options: ['Awarded', 'Engineering', 'Procurement', 'Execution', 'Commissioning', 'Completed'] },
    { name: 'contactPerson', label: 'Contact Person', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'textarea', fullWidth: true },
  ];

  const totalOrder = db.Contractor_Orders.reduce((a, r) => a + (r.totalOrderValueCr || 0), 0);
  const totalValve = db.Contractor_Orders.reduce((a, r) => a + (r.estValvePackageCr || 0), 0);
  const totalVti = db.Contractor_Orders.reduce((a, r) => a + (r.vtiOpportunityCr || 0), 0);

  return (
    <CrudModuleView<ContractorOrderRecord>
      tab="Contractor_Orders"
      title="Contractor Order Book"
      subtitle="Track contractor-wise awards, execution schedules, and balance valve package opportunities."
      rows={db.Contractor_Orders}
      fields={fields}
      exportFilename="VTI_Contractor_Order_Book"
      recordLabel={(r) => `${r.contractorName} – ${r.projectName}`}
      searchKeys={(r) => [r.id, r.contractorName, r.projectName, r.endCustomer, r.state].join(' ')}
      topSlot={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Orders Tracked" value={String(db.Contractor_Orders.length)} />
          <StatCard label="Total Order Value" value={formatCr(totalOrder)} />
          <StatCard label="Est. Valve Packages" value={formatCr(totalValve)} />
          <StatCard label="VTI Opportunity" value={formatCr(totalVti)} />
        </div>
      }
      filters={[
        { key: 'sector', label: 'Sectors', options: sectors, match: (r, v) => r.sector === v },
        { key: 'status', label: 'Statuses', options: ['Awarded', 'Engineering', 'Procurement', 'Execution', 'Commissioning', 'Completed'], match: (r, v) => r.projectStatus === v },
      ]}
      columns={[
        { key: 'contractorName', label: 'Contractor', render: (r) => <span className="font-semibold text-[#0B1D34]">{r.contractorName}</span> },
        { key: 'projectName', label: 'Project' },
        { key: 'endCustomer', label: 'End Customer' },
        { key: 'projectStatus', label: 'Status' },
        { key: 'totalOrderValueCr', label: 'Order Value', align: 'right', render: (r) => formatCr(r.totalOrderValueCr) },
        { key: 'estValvePackageCr', label: 'Valve Pkg', align: 'right', render: (r) => formatCr(r.estValvePackageCr) },
        { key: 'vtiOpportunityCr', label: 'VTI Opp.', align: 'right', render: (r) => formatCr(r.vtiOpportunityCr) },
      ]}
    />
  );
};

export const BidResultsModule: React.FC = () => {
  const { db, permissions, createRecord, notify } = useMis();
  const [syncingPdfs, setSyncingPdfs] = useState(false);

  const missingPdfTenders = useMemo(() => {
    const existing = new Set(
      db.Bid_Results.map((b) => (b.tenderRef || '').trim().toLowerCase()).filter(Boolean)
    );
    return WATER_DIVISION_TENDERS.filter(
      (t) => !existing.has(t.tenderRef.trim().toLowerCase())
    );
  }, [db.Bid_Results]);

  const handleSyncMissingPdfs = async () => {
    if (!permissions.canCreate || missingPdfTenders.length === 0 || syncingPdfs) return;
    setSyncingPdfs(true);
    let synced = 0;
    for (const item of missingPdfTenders) {
      const ok = await createRecord('Bid_Results', toBidResultPayload(item), true);
      if (ok) synced += 1;
    }
    setSyncingPdfs(false);
    if (synced > 0) {
      notify(`Synced ${synced} Water Division tender(s) to Bid_Results.`, 'success');
    }
  };

  const stats = useMemo(() => {
    const won = db.Bid_Results.filter((b) => b.result === 'Won').length;
    const lost = db.Bid_Results.filter((b) => b.result === 'Lost').length;
    const decided = won + lost;
    const winRate = decided > 0 ? (won / decided) * 100 : 0;

    const compMap = new Map<string, { competitor: string; wins: number; valueCr: number }>();
    db.Bid_Results.forEach((b) => {
      if (b.result !== 'Lost') return;
      const k = b.winningBidder || b.competitor || 'Unknown';
      const cur = compMap.get(k) || { competitor: k, wins: 0, valueCr: 0 };
      cur.wins += 1;
      cur.valueCr += b.winningPriceCr || b.estimatedValueCr || 0;
      compMap.set(k, cur);
    });
    return {
      won,
      lost,
      winRate,
      competitorData: Array.from(compMap.values()).sort((a, b) => b.wins - a.wins).slice(0, 8),
    };
  }, [db.Bid_Results]);

  const fields: FieldDef[] = [
    { name: 'tenderRef', label: 'Tender Reference', type: 'text', required: true },
    { name: 'customer', label: 'Customer', type: 'text', required: true },
    { name: 'projectName', label: 'Project', type: 'text' },
    { name: 'valveDescription', label: 'Valve Description', type: 'text' },
    { name: 'quantity', label: 'Quantity', type: 'text' },
    { name: 'estimatedValueCr', label: 'Estimated Value (₹ Cr)', type: 'number' },
    { name: 'vtiQuotedValueCr', label: 'VTI Quoted Value (₹ Cr)', type: 'number' },
    { name: 'winningBidder', label: 'Winning Bidder', type: 'text' },
    { name: 'winningPriceCr', label: 'Winning Price (₹ Cr)', type: 'number' },
    { name: 'competitor', label: 'Primary Competitor', type: 'text' },
    { name: 'result', label: 'Result', type: 'select', required: true, options: ['Won', 'Lost', 'Pending', 'Cancelled', 'No Bid'] },
    { name: 'bidDate', label: 'Bid Date', type: 'date' },
    { name: 'reason', label: 'Reason for Win / Loss', type: 'textarea', fullWidth: true },
    { name: 'remarks', label: 'Remarks', type: 'textarea', fullWidth: true },
  ];

  return (
    <CrudModuleView<BidResultRecord>
      tab="Bid_Results"
      title="Bid Results & Competitor Tracking"
      subtitle="Analyze tender outcomes, win rates, competitor pricing, and reasons for win or loss."
      rows={db.Bid_Results}
      fields={fields}
      exportFilename="VTI_Bid_Results"
      recordLabel={(r) => `${r.tenderRef} – ${r.customer}`}
      searchKeys={(r) =>
        [r.id, r.tenderRef, r.customer, r.projectName, r.winningBidder, r.competitor, r.valveDescription].join(' ')
      }
      topSlot={
        <div className="space-y-4">
          {permissions.canCreate && missingPdfTenders.length > 0 && (
            <div className="bg-[#FFFDF8] border border-[#E7CFA0] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                <strong className="text-[#0B1D34]">
                  {missingPdfTenders.length} Water Division PDF tender(s)
                </strong>{' '}
                (GeM &amp; E-Procurement) are not yet in your connected Google Sheet.
              </div>
              <button
                type="button"
                disabled={syncingPdfs}
                onClick={() => void handleSyncMissingPdfs()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {syncingPdfs
                  ? 'Syncing...'
                  : `Sync ${missingPdfTenders.length} Water Division Tenders to Sheet`}
              </button>
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Bids Logged" value={String(db.Bid_Results.length)} />
            <StatCard label="Won" value={String(stats.won)} />
            <StatCard label="Lost" value={String(stats.lost)} />
            <StatCard label="Win Rate" value={`${stats.winRate.toFixed(1)}%`} />
          </div>
          {stats.competitorData.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-bold text-[#0B1D34] mb-3">
                Competitor Wins (Lost Opportunities)
              </h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.competitorData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="competitor" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="wins" name="Bids Won" fill="#C8922E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      }
      filters={[
        { key: 'result', label: 'Results', options: ['Won', 'Lost', 'Pending', 'Cancelled', 'No Bid'], match: (r, v) => r.result === v },
      ]}
      columns={[
        { key: 'tenderRef', label: 'Tender Ref', render: (r) => <span className="font-mono font-semibold text-[#0B1D34]">{r.tenderRef}</span> },
        { key: 'customer', label: 'Customer' },
        { key: 'projectName', label: 'Project' },
        { key: 'vtiQuotedValueCr', label: 'VTI Quote', align: 'right', render: (r) => formatCr(r.vtiQuotedValueCr) },
        { key: 'winningBidder', label: 'Winner' },
        { key: 'winningPriceCr', label: 'Win Price', align: 'right', render: (r) => formatCr(r.winningPriceCr) },
        {
          key: 'result',
          label: 'Result',
          render: (r) => (
            <span
              className={`font-semibold ${
                r.result === 'Won'
                  ? 'text-emerald-700'
                  : r.result === 'Lost'
                    ? 'text-red-700'
                    : 'text-slate-600'
              }`}
            >
              {r.result}
            </span>
          ),
        },
        { key: 'bidDate', label: 'Date', render: (r) => formatShortDate(r.bidDate) },
      ]}
    />
  );
};

export const TravelPlansModule: React.FC = () => {
  const { db, getMasterList, setRoute } = useMis();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const states = getMasterList('State');
  const visitTypes = getMasterList('Visit Type', ['Dealer meeting', 'Plant visit', 'EPC / consultant meeting', 'Market survey']);

  const fields: FieldDef[] = [
    { name: 'plannedDate', label: 'Planned Date', type: 'date', required: true },
    { name: 'city', label: 'City', type: 'text', required: true },
    { name: 'state', label: 'State', type: 'select', required: true, options: states },
    { name: 'entityName', label: 'Dealer / Customer / EPC', type: 'text', required: true },
    { name: 'visitType', label: 'Visit Type', type: 'select', required: true, options: visitTypes },
    { name: 'assignedEmployee', label: 'Assigned VTI Employee', type: 'text' },
    { name: 'contactPerson', label: 'Contact Person', type: 'text' },
    { name: 'status', label: 'Visit Status', type: 'select', options: ['Planned', 'Completed', 'Rescheduled', 'Cancelled'], defaultValue: 'Planned' },
    { name: 'actualDate', label: 'Actual Visit Date', type: 'date' },
    { name: 'estimatedExpenseInr', label: 'Estimated Travel Expense (₹)', type: 'number' },
    { name: 'opportunityGeneratedCr', label: 'Opportunity Generated (₹ Cr)', type: 'number' },
    { name: 'followUpDate', label: 'Follow-Up Date', type: 'date' },
    { name: 'objective', label: 'Meeting Objective', type: 'textarea', fullWidth: true },
    { name: 'itinerary', label: 'Travel Itinerary', type: 'textarea', fullWidth: true },
    { name: 'outcome', label: 'Meeting Outcome', type: 'textarea', fullWidth: true },
    { name: 'nextAction', label: 'Next Action', type: 'text', fullWidth: true },
  ];

  const completed = db.Travel_Plans.filter((v) => v.status === 'Completed').length;
  const planned = db.Travel_Plans.filter((v) => v.status === 'Planned').length;
  const totalExp = db.Travel_Plans.reduce((a, v) => a + (v.estimatedExpenseInr || 0), 0);

  const calendarGroups = useMemo(() => {
    const map = new Map<string, TravelPlanRecord[]>();
    db.Travel_Plans.forEach((v) => {
      const k = (v.plannedDate || 'Unscheduled').slice(0, 7);
      map.set(k, [...(map.get(k) || []), v]);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [db.Travel_Plans]);

  return (
    <div className="space-y-4">
      {viewMode === 'calendar' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#0B1D34]">Travel &amp; Visit Calendar</h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">Monthly schedule grouped from live Google Sheets travel plans.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white cursor-pointer"
              >
                List View
              </button>
              <button
                type="button"
                onClick={() => setRoute('network_map')}
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B1D34] text-white cursor-pointer"
              >
                View on India Map
              </button>
            </div>
          </div>
          {calendarGroups.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              No visits scheduled yet. Switch to List View to add a planned visit.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {calendarGroups.map(([month, items]) => (
                <div key={month} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-sm font-bold text-[#0B1D34] pb-2 border-b border-slate-100 font-mono">
                    {month}
                  </div>
                  <div className="divide-y divide-slate-100 mt-1">
                    {items.map((it) => (
                      <div key={it.id} className="py-2.5 text-xs">
                        <div className="font-semibold text-[#0B1D34]">{it.entityName}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatShortDate(it.plannedDate)} · {it.city}, {it.state} · {it.status}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {it.assignedEmployee || 'Unassigned'} · {it.visitType}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <CrudModuleView<TravelPlanRecord>
          tab="Travel_Plans"
          title="Travel & Visit Planning"
          subtitle="Schedule market visits, track completed vs planned trips, and monitor travel expenses."
          rows={db.Travel_Plans}
          fields={fields}
          exportFilename="VTI_Travel_Plans"
          recordLabel={(r) => `${r.entityName} (${r.city})`}
          searchKeys={(r) => [r.id, r.entityName, r.city, r.state, r.assignedEmployee, r.objective].join(' ')}
          headerExtra={
            <>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Calendar View
              </button>
              <button
                type="button"
                onClick={() => setRoute('network_map')}
                className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                India Map
              </button>
            </>
          }
          topSlot={
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <StatCard label="Total Visits" value={String(db.Travel_Plans.length)} />
              <StatCard label="Planned" value={String(planned)} />
              <StatCard label="Completed" value={String(completed)} />
              <StatCard label="Est. Travel Expense" value={formatInr(totalExp)} />
            </div>
          }
          filters={[
            { key: 'state', label: 'States', options: states, match: (r, v) => r.state === v },
            { key: 'status', label: 'Statuses', options: ['Planned', 'Completed', 'Rescheduled', 'Cancelled'], match: (r, v) => r.status === v },
            { key: 'type', label: 'Visit Types', options: visitTypes, match: (r, v) => r.visitType === v },
          ]}
          columns={[
            { key: 'plannedDate', label: 'Planned', render: (r) => formatShortDate(r.plannedDate) },
            { key: 'entityName', label: 'Entity', render: (r) => <span className="font-semibold text-[#0B1D34]">{r.entityName}</span> },
            { key: 'city', label: 'City / State', render: (r) => `${r.city}, ${r.state}` },
            { key: 'visitType', label: 'Type' },
            { key: 'assignedEmployee', label: 'Owner' },
            { key: 'estimatedExpenseInr', label: 'Est. Cost', align: 'right', render: (r) => formatInr(r.estimatedExpenseInr) },
            { key: 'status', label: 'Status' },
          ]}
        />
      )}
    </div>
  );
};

export const VisitReportsModule: React.FC = () => {
  const { db, getMasterList } = useMis();
  const states = getMasterList('State');

  const fields: FieldDef[] = [
    { name: 'visitDate', label: 'Visit Date', type: 'date', required: true },
    { name: 'customer', label: 'Customer / Company', type: 'text', required: true },
    { name: 'location', label: 'Location / City', type: 'text' },
    { name: 'state', label: 'State', type: 'select', options: states },
    { name: 'linkedEntityType', label: 'Linked Module', type: 'select', options: ['Project', 'Dealer', 'Prospect', 'Strategic Account', 'General'] },
    { name: 'linkedEntityId', label: 'Linked Record ID', type: 'text', placeholder: 'e.g. PRJ-0001 or DLR-0001' },
    { name: 'peopleMet', label: 'People Met', type: 'text' },
    { name: 'vtiAttendees', label: 'VTI Attendees', type: 'text' },
    { name: 'discussionSummary', label: 'Discussion Summary', type: 'textarea', required: true, fullWidth: true },
    { name: 'technicalRequirements', label: 'Technical Requirements', type: 'textarea', fullWidth: true },
    { name: 'commercialRequirements', label: 'Commercial Requirements', type: 'textarea', fullWidth: true },
    { name: 'projectOpportunities', label: 'Project Opportunities Identified', type: 'textarea', fullWidth: true },
    { name: 'competitorInfo', label: 'Competitor Information', type: 'text' },
    { name: 'customerFeedback', label: 'Customer Feedback', type: 'text' },
    { name: 'agreedActions', label: 'Agreed Action Points', type: 'textarea', fullWidth: true },
    { name: 'responsiblePerson', label: 'Responsible Person', type: 'text' },
    { name: 'followUpDate', label: 'Follow-Up Date', type: 'date' },
    { name: 'status', label: 'Status', type: 'select', options: ['Open', 'Follow-Up Pending', 'Closed'], defaultValue: 'Open' },
  ];

  return (
    <CrudModuleView<VisitReportRecord>
      tab="Visit_Reports"
      title="Customer Visit Reports / Meeting Log"
      subtitle="Document field meetings, technical/commercial requirements, competitor intel, and action points."
      rows={db.Visit_Reports}
      fields={fields}
      exportFilename="VTI_Visit_Reports"
      recordLabel={(r) => `${r.customer} (${formatShortDate(r.visitDate)})`}
      searchKeys={(r) => [r.id, r.customer, r.location, r.discussionSummary, r.responsiblePerson].join(' ')}
      filters={[
        { key: 'status', label: 'Statuses', options: ['Open', 'Follow-Up Pending', 'Closed'], match: (r, v) => r.status === v },
        { key: 'linked', label: 'Linked Type', options: ['Project', 'Dealer', 'Prospect', 'Strategic Account', 'General'], match: (r, v) => r.linkedEntityType === v },
      ]}
      columns={[
        { key: 'visitDate', label: 'Visit Date', render: (r) => formatShortDate(r.visitDate) },
        { key: 'customer', label: 'Customer', render: (r) => <span className="font-semibold text-[#0B1D34]">{r.customer}</span> },
        { key: 'location', label: 'Location' },
        { key: 'linkedEntityType', label: 'Linked To', render: (r) => r.linkedEntityId ? `${r.linkedEntityType} · ${r.linkedEntityId}` : r.linkedEntityType || '—' },
        { key: 'responsiblePerson', label: 'Owner' },
        { key: 'followUpDate', label: 'Follow-Up', render: (r) => formatShortDate(r.followUpDate) },
        { key: 'status', label: 'Status' },
      ]}
    />
  );
};

export const ActivitiesModule: React.FC = () => {
  const { db } = useMis();

  const overdueCount = db.Activities.filter((a) => isActivityOverdue(a)).length;
  const pendingCount = db.Activities.filter((a) => a.status === 'Pending' || a.status === 'In Progress').length;
  const completedCount = db.Activities.filter((a) => a.status === 'Completed').length;

  const fields: FieldDef[] = [
    { name: 'description', label: 'Activity Description', type: 'textarea', required: true, fullWidth: true },
    { name: 'linkedEntityType', label: 'Linked Entity Type', type: 'select', options: ['Project', 'Dealer', 'Prospect', 'Strategic Account', 'Bid', 'General'] },
    { name: 'linkedEntityName', label: 'Linked Customer / Project / Dealer', type: 'text' },
    { name: 'assignedEmployee', label: 'Assigned Employee', type: 'text' },
    { name: 'priority', label: 'Priority', type: 'select', required: true, options: ['High', 'Medium', 'Low'], defaultValue: 'Medium' },
    { name: 'dueDate', label: 'Due Date', type: 'date', required: true },
    { name: 'status', label: 'Status', type: 'select', required: true, options: ['Pending', 'In Progress', 'Completed', 'Overdue', 'Cancelled'], defaultValue: 'Pending' },
    { name: 'completionDate', label: 'Completion Date', type: 'date' },
    { name: 'remarks', label: 'Remarks', type: 'textarea', fullWidth: true },
  ];

  return (
    <CrudModuleView<ActivityRecord>
      tab="Activities"
      title="Sales Activity & Follow-Up Tracker"
      subtitle="Centralized task management feeding live overdue and pending indicators on the dashboard."
      rows={db.Activities}
      fields={fields}
      exportFilename="VTI_Sales_Activities"
      recordLabel={(r) => r.description.slice(0, 48)}
      searchKeys={(r) => [r.id, r.description, r.linkedEntityName, r.assignedEmployee, r.remarks].join(' ')}
      topSlot={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Total Tasks" value={String(db.Activities.length)} />
          <StatCard label="Pending / Active" value={String(pendingCount)} />
          <StatCard label="Overdue" value={String(overdueCount)} />
          <StatCard label="Completed" value={String(completedCount)} />
        </div>
      }
      filters={[
        { key: 'priority', label: 'Priorities', options: ['High', 'Medium', 'Low'], match: (r, v) => r.priority === v },
        { key: 'status', label: 'Statuses', options: ['Pending', 'In Progress', 'Completed', 'Overdue', 'Cancelled'], match: (r, v) => r.status === v },
      ]}
      columns={[
        { key: 'description', label: 'Activity', render: (r) => <span className="font-medium text-[#0B1D34]">{r.description}</span> },
        { key: 'linkedEntityName', label: 'Linked Entity' },
        { key: 'assignedEmployee', label: 'Assigned To' },
        {
          key: 'priority',
          label: 'Priority',
          render: (r) => (
            <span className={r.priority === 'High' ? 'font-semibold text-red-700' : r.priority === 'Medium' ? 'text-amber-700 font-medium' : 'text-slate-600'}>
              {r.priority}
            </span>
          ),
        },
        {
          key: 'dueDate',
          label: 'Due Date',
          render: (r) => (
            <span className={isActivityOverdue(r) ? 'text-red-700 font-semibold' : ''}>
              {formatShortDate(r.dueDate)}
              {isActivityOverdue(r) ? ' (Overdue)' : ''}
            </span>
          ),
        },
        { key: 'status', label: 'Status' },
      ]}
    />
  );
};

const StatCard: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
    <div className="text-[11px] text-slate-500 font-medium">{label}</div>
    <div className="font-display text-lg font-bold text-[#0B1D34] tabular-nums mt-0.5">{value}</div>
  </div>
);
