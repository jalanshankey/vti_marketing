import React, { useMemo, useState } from 'react';
import { Mail, MessageCircle, UserPlus } from 'lucide-react';
import { useMis } from '../../context/MisContext';
import {
  calcProjectOpportunities,
  formatCr,
  getAssumptions,
  isProjectCounted,
} from '../../shared/calculations';
import { sanitizePhoneForWhatsApp } from '../../shared/vtiCompanyProfile';
import { CrudModuleView, type FieldDef } from '../CrudModuleView';
import type { IntroMailPrefill } from '../IntroMailComposer';
import type {
  DealerRecord,
  ProjectRecord,
  ProspectRecord,
  StrategicAccountRecord,
} from '../../shared/types';

export const DealersModule: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const { db, getMasterList } = useMis();
  const states = getMasterList('State');
  const statuses = getMasterList('Dealer Status', ['Existing dealer', 'Appointed', 'Active', 'Inactive']);
  const territories = getMasterList('Territory');

  const fields: FieldDef[] = [
    { name: 'companyName', label: 'Company Name', type: 'text', required: true },
    { name: 'city', label: 'City', type: 'text' },
    { name: 'state', label: 'State', type: 'select', required: true, options: states },
    { name: 'territory', label: 'Territory Covered', type: 'text', required: true, placeholder: 'e.g. Tamil Nadu / Central India' },
    { name: 'contactPerson', label: 'Contact Person', type: 'text' },
    { name: 'designation', label: 'Designation', type: 'text' },
    { name: 'mobile', label: 'Mobile Number', type: 'text' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'website', label: 'Website', type: 'url' },
    { name: 'businessCategory', label: 'Business Category', type: 'text' },
    { name: 'sectorsServed', label: 'Industrial Sectors Served', type: 'text' },
    { name: 'existingPortfolio', label: 'Existing Product Portfolio', type: 'text' },
    { name: 'competingBrands', label: 'Competing Valve Brands', type: 'text' },
    { name: 'status', label: 'Dealership Status', type: 'select', required: true, options: statuses, defaultValue: 'Existing dealer' },
    { name: 'agreementType', label: 'Agreement Type', type: 'select', options: ['Exclusive', 'Non-Exclusive', 'Provisional', 'Project-Specific', 'Pending'] },
    { name: 'agreementStart', label: 'Agreement Start Date', type: 'date' },
    { name: 'agreementExpiry', label: 'Agreement Expiry Date', type: 'date' },
    { name: 'annualTargetCr', label: 'Annual Sales Target (₹ Cr)', type: 'number' },
    { name: 'actualSalesCr', label: 'Actual Sales (₹ Cr)', type: 'number' },
    { name: 'openEnquiries', label: 'Open Enquiries', type: 'number' },
    { name: 'relationshipOwner', label: 'VTI Relationship Owner', type: 'text' },
    { name: 'lastReviewDate', label: 'Last Review Date', type: 'date' },
    { name: 'remarks', label: 'Remarks', type: 'textarea', fullWidth: true },
  ];

  const totalTarget = db.Dealers.reduce((a, d) => a + (d.annualTargetCr || 0), 0);
  const totalSales = db.Dealers.reduce((a, d) => a + (d.actualSalesCr || 0), 0);
  const totalEnq = db.Dealers.reduce((a, d) => a + (d.openEnquiries || 0), 0);

  return (
    <CrudModuleView<DealerRecord>
      tab="Dealers"
      title="Dealer Register"
      subtitle="Authorized existing and appointed Valve Tech Industries dealers across India."
      rows={db.Dealers}
      fields={fields}
      exportFilename="VTI_Dealer_Register"
      recordLabel={(r) => r.companyName}
      searchKeys={(r) =>
        [r.id, r.companyName, r.city, r.state, r.territory, r.contactPerson, r.relationshipOwner].join(' ')
      }
      extraRowActions={(r) => {
        const wa = sanitizePhoneForWhatsApp(r.mobile);
        return (
          <>
            {onOpenIntroMail && (
              <button
                type="button"
                onClick={() =>
                  onOpenIntroMail({
                    to: r.email || '',
                    recipientName: r.contactPerson || 'Sir/Madam',
                    companyName: r.companyName,
                    entityType: 'Dealer',
                    templateId: 'dealership_invite',
                  })
                }
                className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
                title="Send introduction mail"
              >
                <Mail className="w-3.5 h-3.5" />
              </button>
            )}
            {wa && (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                title="Message on WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            )}
          </>
        );
      }}
      extraDetailActions={(r, close) =>
        onOpenIntroMail ? (
          <button
            type="button"
            onClick={() => {
              close();
              onOpenIntroMail({
                to: r.email || '',
                recipientName: r.contactPerson || 'Sir/Madam',
                companyName: r.companyName,
                entityType: 'Dealer',
                templateId: 'dealership_invite',
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D34] hover:bg-slate-50 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            Intro Mail
          </button>
        ) : null
      }
      topSlot={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStat label="Total Dealers" value={String(db.Dealers.length)} />
          <MiniStat label="Annual Target" value={formatCr(totalTarget)} />
          <MiniStat label="Actual Sales" value={formatCr(totalSales)} />
          <MiniStat label="Open Enquiries" value={String(totalEnq)} />
        </div>
      }
      filters={[
        { key: 'state', label: 'States', options: Array.from(new Set(db.Dealers.map((d) => d.state).filter(Boolean))).sort(), match: (r, v) => r.state === v },
        { key: 'status', label: 'Statuses', options: statuses, match: (r, v) => r.status === v },
        { key: 'territory', label: 'Territories', options: territories, match: (r, v) => (r.territory || '').includes(v) },
      ]}
      columns={[
        {
          key: 'companyName',
          label: 'Dealer',
          render: (r) => (
            <div>
              <div className="font-semibold text-[#0B1D34]">{r.companyName}</div>
              <div className="text-[11px] text-slate-500">
                {r.city || 'Pending'} · {r.state}
              </div>
            </div>
          ),
        },
        { key: 'territory', label: 'Territory' },
        {
          key: 'contactPerson',
          label: 'Primary Contact',
          render: (r) => (
            <div>
              <div>{r.contactPerson || 'Pending'}</div>
              <div className="text-[11px] text-slate-500">{r.mobile || '—'}</div>
            </div>
          ),
        },
        { key: 'status', label: 'Status' },
        {
          key: 'annualTargetCr',
          label: 'Target (₹ Cr)',
          align: 'right',
          render: (r) => formatCr(r.annualTargetCr),
        },
        {
          key: 'actualSalesCr',
          label: 'Actual (₹ Cr)',
          align: 'right',
          render: (r) => formatCr(r.actualSalesCr),
        },
        { key: 'relationshipOwner', label: 'Owner' },
      ]}
    />
  );
};

export const ProspectsModule: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const {
    db,
    permissions,
    userProfile,
    getMasterList,
    createRecord,
    updateRecord,
    requestConfirm,
    notify,
  } = useMis();
  const states = getMasterList('State');

  const handleConvertToDealer = (prospect: ProspectRecord, afterClose?: () => void) => {
    if (!permissions.canCreate || !permissions.canEdit) return;
    const todayIso = new Date().toISOString().slice(0, 10);
    requestConfirm({
      title: `Convert "${prospect.companyName}" to Dealer?`,
      description:
        'Creates a new Dealer Register record, marks this prospect Appointed (Approved), and logs the milestone in Activity Tracker.',
      confirmLabel: 'Convert to Dealer',
      tone: 'primary',
      onConfirm: async () => {
        const created = await createRecord(
          'Dealers',
          {
            companyName: prospect.companyName,
            city: prospect.city,
            state: prospect.state,
            territory: prospect.territory || prospect.state,
            contactPerson: prospect.contactPerson,
            designation: '',
            mobile: prospect.mobile,
            email: prospect.email,
            website: prospect.website,
            businessCategory: prospect.businessCategory,
            sectorsServed: prospect.sectorsServed,
            existingPortfolio: prospect.existingValveBrands,
            competingBrands: '',
            status: 'Appointed',
            agreementType: 'Provisional',
            agreementStart: todayIso,
            agreementExpiry: '',
            annualTargetCr: null,
            actualSalesCr: null,
            openEnquiries: null,
            relationshipOwner: prospect.owner || userProfile.displayName,
            lastReviewDate: todayIso,
            remarks: `Converted from Prospect ${prospect.id}. ${prospect.qualificationNotes || ''}`.trim(),
          },
          true
        );
        if (!created) return;
        await updateRecord(
          'Prospects',
          prospect.id,
          { status: 'Appointed', appointmentDecision: 'Approved' },
          prospect.version,
          { skipConfirm: true, label: prospect.companyName }
        );
        await createRecord(
          'Activities',
          {
            description: `Converted dealer prospect to appointed dealer: ${prospect.companyName}`,
            linkedEntityType: 'Dealer',
            linkedEntityName: prospect.companyName,
            assignedEmployee: prospect.owner || userProfile.displayName,
            priority: 'High',
            dueDate: todayIso,
            status: 'Completed',
            completionDate: todayIso,
            remarks: `Source Prospect ID: ${prospect.id}`,
          },
          true
        );
        notify(`${prospect.companyName} converted to Appointed Dealer.`, 'success');
        afterClose?.();
      },
    });
  };
  const statuses = getMasterList('Prospect Status', [
    'To qualify',
    'Contacted',
    'Meeting planned',
    'Negotiation',
    'Appointed',
    'Rejected',
    'On Hold',
  ]);
  const territories = getMasterList('Territory');

  const fields: FieldDef[] = [
    { name: 'companyName', label: 'Company Name', type: 'text', required: true },
    { name: 'city', label: 'City', type: 'text' },
    { name: 'state', label: 'State', type: 'select', required: true, options: states },
    { name: 'territory', label: 'Territory', type: 'text' },
    { name: 'businessCategory', label: 'Business Category', type: 'text' },
    { name: 'contactPerson', label: 'Contact Person', type: 'text' },
    { name: 'mobile', label: 'Mobile Number', type: 'text' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'website', label: 'Website', type: 'url' },
    { name: 'sectorsServed', label: 'Industrial Sectors Served', type: 'text' },
    { name: 'customerRelationships', label: 'Customer Relationships', type: 'text' },
    { name: 'existingValveBrands', label: 'Existing Valve Brands', type: 'text' },
    { name: 'businessCapability', label: 'Business Capability', type: 'text' },
    { name: 'fitRating', label: 'VTI Fit Rating', type: 'select', required: true, options: ['A', 'B', 'C'], defaultValue: 'B' },
    { name: 'status', label: 'Prospect Status', type: 'select', required: true, options: statuses, defaultValue: 'To qualify' },
    { name: 'owner', label: 'VTI Owner', type: 'text' },
    { name: 'verification', label: 'Verification Status', type: 'select', options: ['Unverified lead', 'Verified', 'Disqualified'], defaultValue: 'Unverified lead' },
    { name: 'lastContactDate', label: 'Last Contact Date', type: 'date' },
    { name: 'nextFollowUpDate', label: 'Next Follow-Up Date', type: 'date' },
    { name: 'meetingDetails', label: 'Meeting Details', type: 'textarea', fullWidth: true },
    { name: 'qualificationNotes', label: 'Qualification Notes', type: 'textarea', fullWidth: true },
    { name: 'appointmentDecision', label: 'Appointment Decision', type: 'select', options: ['Pending', 'Recommended', 'Approved', 'Hold', 'Rejected'], defaultValue: 'Pending' },
  ];

  const fitA = db.Prospects.filter((p) => p.fitRating === 'A').length;
  const activeNeg = db.Prospects.filter((p) => ['Contacted', 'Meeting planned', 'Negotiation'].includes(p.status)).length;
  const appointed = db.Prospects.filter((p) => p.status === 'Appointed').length;

  return (
    <CrudModuleView<ProspectRecord>
      tab="Prospects"
      title="Dealer Prospects"
      subtitle="Candidate channel partners across India tracked from qualification through appointment."
      rows={db.Prospects}
      fields={fields}
      exportFilename="VTI_Dealer_Prospects"
      recordLabel={(r) => r.companyName}
      searchKeys={(r) =>
        [r.id, r.companyName, r.city, r.state, r.businessCategory, r.owner, r.qualificationNotes].join(' ')
      }
      extraRowActions={(r) => {
        const wa = sanitizePhoneForWhatsApp(r.mobile);
        return (
          <>
            {onOpenIntroMail && (
              <button
                type="button"
                onClick={() =>
                  onOpenIntroMail({
                    to: r.email || '',
                    recipientName: r.contactPerson || 'Sir/Madam',
                    companyName: r.companyName,
                    entityType: 'Prospect',
                    templateId: 'dealership_invite',
                  })
                }
                className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
                title="Send introduction mail"
              >
                <Mail className="w-3.5 h-3.5" />
              </button>
            )}
            {wa && (
              <a
                href={`https://wa.me/${wa}?text=${encodeURIComponent(
                  `Greetings from VTI Group (Valve Tech Industries). We would like to connect with ${r.companyName} regarding an authorized dealership partnership.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                title="Message on WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            )}
            {r.status !== 'Appointed' && permissions.canCreate && permissions.canEdit && (
              <button
                type="button"
                onClick={() => handleConvertToDealer(r)}
                className="p-1.5 rounded text-[var(--brand-secondary)] hover:bg-slate-100 cursor-pointer"
                title="Convert to Appointed Dealer"
              >
                <UserPlus className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        );
      }}
      extraDetailActions={(r, close) => (
        <>
          {r.status !== 'Appointed' && permissions.canCreate && permissions.canEdit && (
            <button
              type="button"
              onClick={() => handleConvertToDealer(r, close)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Convert to Dealer
            </button>
          )}
          {onOpenIntroMail && (
            <button
              type="button"
              onClick={() => {
                close();
                onOpenIntroMail({
                  to: r.email || '',
                  recipientName: r.contactPerson || 'Sir/Madam',
                  companyName: r.companyName,
                  entityType: 'Prospect',
                  templateId: 'dealership_invite',
                });
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D34] hover:bg-slate-50 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              Intro Mail
            </button>
          )}
        </>
      )}
      topSlot={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStat label="Total Prospects" value={String(db.Prospects.length)} />
          <MiniStat label="Fit Rating A" value={String(fitA)} />
          <MiniStat label="Active Engagement" value={String(activeNeg)} />
          <MiniStat label="Appointed" value={String(appointed)} />
        </div>
      }
      filters={[
        { key: 'state', label: 'States', options: Array.from(new Set(db.Prospects.map((p) => p.state).filter(Boolean))).sort(), match: (r, v) => r.state === v },
        { key: 'territory', label: 'Territories', options: territories, match: (r, v) => (r.territory || r.state || '').includes(v) },
        { key: 'fit', label: 'Fit Ratings', options: ['A', 'B', 'C'], match: (r, v) => r.fitRating === v },
        { key: 'status', label: 'Statuses', options: statuses, match: (r, v) => r.status === v },
        { key: 'owner', label: 'Owners', options: Array.from(new Set(db.Prospects.map((p) => p.owner).filter(Boolean))).sort(), match: (r, v) => r.owner === v },
      ]}
      columns={[
        {
          key: 'companyName',
          label: 'Company',
          render: (r) => (
            <div>
              <div className="font-semibold text-[#0B1D34]">{r.companyName}</div>
              <div className="text-[11px] text-slate-500">
                {r.city} · {r.state}
              </div>
            </div>
          ),
        },
        { key: 'businessCategory', label: 'Category' },
        {
          key: 'fitRating',
          label: 'Fit',
          render: (r) => (
            <span
              className={`font-mono font-bold ${
                r.fitRating === 'A'
                  ? 'text-emerald-700'
                  : r.fitRating === 'B'
                    ? 'text-amber-700'
                    : 'text-slate-500'
              }`}
            >
              {r.fitRating}
            </span>
          ),
        },
        { key: 'status', label: 'Status' },
        { key: 'verification', label: 'Verification' },
        { key: 'owner', label: 'Owner' },
        { key: 'nextFollowUpDate', label: 'Next Follow-Up' },
      ]}
    />
  );
};

export const ProjectsModule: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const { db, getMasterList } = useMis();
  const [activeSector, setActiveSector] = useState<string>('All');
  const assumptions = useMemo(() => getAssumptions(db.Assumptions), [db.Assumptions]);

  const sectors = getMasterList('Sector', [
    'Water',
    'Oil & Gas',
    'Steel',
    'Power',
    'Marine',
    'Chemical & Other',
  ]);
  const states = getMasterList('State');
  const stages = getMasterList('Project Stage');

  const scopedRows = useMemo(
    () =>
      activeSector === 'All'
        ? db.Projects
        : db.Projects.filter((p) => p.sector === activeSector),
    [activeSector, db.Projects]
  );

  const stats = useMemo(() => {
    let counted = 0;
    let pipeline = 0;
    let valve = 0;
    let target = 0;
    for (const p of scopedRows) {
      if (!isProjectCounted(p)) continue;
      counted++;
      const c = calcProjectOpportunities(p, assumptions);
      pipeline += p.projectValueCr || 0;
      valve += c.valveOpportunityCr || 0;
      target += c.vtiTargetCr || 0;
    }
    return { counted, excluded: scopedRows.length - counted, pipeline, valve, target };
  }, [assumptions, scopedRows]);

  const fields: FieldDef[] = [
    { name: 'projectName', label: 'Project Name', type: 'text', required: true, fullWidth: true },
    { name: 'sector', label: 'Sector', type: 'select', required: true, options: sectors, defaultValue: activeSector !== 'All' ? activeSector : 'Water' },
    { name: 'state', label: 'State', type: 'text', required: true, placeholder: 'e.g. Odisha or Gujarat / MP' },
    { name: 'location', label: 'Location', type: 'text' },
    { name: 'customer', label: 'Customer / Owner', type: 'text' },
    { name: 'epcContractor', label: 'EPC Contractor', type: 'text' },
    { name: 'consultant', label: 'Consultant', type: 'text' },
    { name: 'projectValueCr', label: 'Project Value (₹ Cr)', type: 'number' },
    { name: 'projectStage', label: 'Project Stage', type: 'select', required: true, options: stages, defaultValue: 'Ongoing' },
    { name: 'orderStatus', label: 'Order Status', type: 'text' },
    { name: 'expectedCompletion', label: 'Expected Completion', type: 'text' },
    { name: 'scope', label: 'Scope', type: 'select', options: ['Core', 'Mixed'], defaultValue: 'Core' },
    { name: 'valvePctOverride', label: `Valve % Override (Default ${assumptions.valveSharePct}%)`, type: 'number' },
    { name: 'vtiTargetPctOverride', label: `VTI Target % Override (Default ${assumptions.vtiTargetPct}%)`, type: 'number' },
    { name: 'potentialValveTypes', label: 'Potential Valve Types', type: 'text' },
    { name: 'relevantVtiProducts', label: 'Relevant VTI Products', type: 'text' },
    { name: 'registrationStatus', label: 'Customer Registration Status', type: 'select', options: ['Pending', 'Registered', 'In Progress', 'Not Required', 'Rejected'] },
    { name: 'competitorInfo', label: 'Competitor Information', type: 'text' },
    { name: 'source', label: 'Source of Information', type: 'text' },
    { name: 'sourceDate', label: 'Source Date', type: 'text' },
    { name: 'assignedEngineer', label: 'Assigned Sales Engineer', type: 'text' },
    { name: 'countInPlan', label: 'Count in Pipeline Totals', type: 'select', options: ['Y', 'N'], defaultValue: 'Y' },
    { name: 'parentProjectId', label: 'Parent Project ID (Prevents Double Count)', type: 'text', placeholder: 'Leave blank unless sub-package' },
    { name: 'nextAction', label: 'Next Action', type: 'text' },
    { name: 'remarks', label: 'Remarks', type: 'textarea', fullWidth: true },
  ];

  return (
    <CrudModuleView<ProjectRecord>
      tab="Projects"
      title="Market Opportunity – Project Pipeline"
      subtitle="Sector-wise industrial capex pipeline with formula-driven valve estimates and duplicate package protection."
      rows={scopedRows}
      fields={fields}
      allowDuplicate
      exportFilename={`VTI_Projects_${activeSector.replace(/[^a-zA-Z0-9]/g, '_')}`}
      recordLabel={(r) => r.projectName}
      searchKeys={(r) =>
        [r.id, r.projectName, r.customer, r.epcContractor, r.state, r.sector, r.remarks].join(' ')
      }
      extraRowActions={(r) =>
        onOpenIntroMail ? (
          <button
            type="button"
            onClick={() =>
              onOpenIntroMail({
                companyName: r.customer || r.projectName,
                entityType: 'Project',
                templateId: 'project_followup',
                customNote: `Regarding valve requirements for ${r.projectName} (${r.state}).`,
              })
            }
            className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
            title="Send introduction mail"
          >
            <Mail className="w-3.5 h-3.5" />
          </button>
        ) : null
      }
      extraDetailActions={(r, close) =>
        onOpenIntroMail ? (
          <button
            type="button"
            onClick={() => {
              close();
              onOpenIntroMail({
                companyName: r.customer || r.projectName,
                entityType: 'Project',
                templateId: 'project_followup',
                customNote: `Regarding valve requirements for ${r.projectName} (${r.state}).`,
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D34] hover:bg-slate-50 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            Intro Mail
          </button>
        ) : null
      }
      topSlot={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <MiniStat label="Counted Projects" value={`${stats.counted}`} sub={stats.excluded > 0 ? `${stats.excluded} excluded / sub-package` : 'Zero duplicates'} />
          <MiniStat label="Pipeline Value" value={formatCr(stats.pipeline)} />
          <MiniStat label={`Valve Opp. (${assumptions.valveSharePct}%)`} value={formatCr(stats.valve)} />
          <MiniStat label={`VTI Target (${assumptions.vtiTargetPct}%)`} value={formatCr(stats.target)} />
        </div>
      }
      toolbarExtra={
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', ...sectors].map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setActiveSector(sec)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeSector === sec
                  ? 'bg-[#0B1D34] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {sec}
            </button>
          ))}
        </div>
      }
      filters={[
        { key: 'state', label: 'States', options: states, match: (r, v) => (r.state || '').includes(v) },
        { key: 'stage', label: 'Stages', options: stages, match: (r, v) => r.projectStage === v },
        { key: 'scope', label: 'Scopes', options: ['Core', 'Mixed'], match: (r, v) => r.scope === v },
        { key: 'counted', label: 'Plan Inclusion', options: ['Counted', 'Excluded / Sub-pkg'], match: (r, v) => (v === 'Counted' ? isProjectCounted(r) : !isProjectCounted(r)) },
      ]}
      columns={[
        {
          key: 'projectName',
          label: 'Project / Client',
          render: (r) => (
            <div className="max-w-xs">
              <div className="font-semibold text-[#0B1D34] leading-snug">
                {r.projectName}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {r.sector} · {r.customer} {!isProjectCounted(r) && '· Sub-package (excluded)'}
              </div>
            </div>
          ),
        },
        { key: 'state', label: 'State' },
        { key: 'projectStage', label: 'Stage' },
        { key: 'epcContractor', label: 'EPC / Bidder', className: 'max-w-[180px] truncate' },
        {
          key: 'projectValueCr',
          label: 'Value (₹ Cr)',
          align: 'right',
          render: (r) => formatCr(r.projectValueCr),
        },
        {
          key: 'valveOpp',
          label: 'Est. Valve',
          align: 'right',
          sortable: false,
          render: (r) => formatCr(calcProjectOpportunities(r, assumptions).valveOpportunityCr),
          exportValue: (r) => calcProjectOpportunities(r, assumptions).valveOpportunityCr ?? '',
        },
        {
          key: 'vtiTarget',
          label: 'VTI Target',
          align: 'right',
          sortable: false,
          render: (r) => formatCr(calcProjectOpportunities(r, assumptions).vtiTargetCr),
          exportValue: (r) => calcProjectOpportunities(r, assumptions).vtiTargetCr ?? '',
        },
      ]}
    />
  );
};

export const AccountsModule: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const { db, getMasterList } = useMis();
  const accountTypes = getMasterList('Account Type', [
    'EPC Company',
    'Engineering Consultant',
    'Contractor',
    'Technology Provider',
    'Industrial Customer',
    'Government / PSU',
  ]);
  const states = getMasterList('State');

  const fields: FieldDef[] = [
    { name: 'companyName', label: 'Company Name', type: 'text', required: true },
    { name: 'accountType', label: 'Account Type', type: 'select', required: true, options: accountTypes },
    { name: 'sector', label: 'Sector / Segment', type: 'text', required: true },
    { name: 'location', label: 'Location / HQ', type: 'text' },
    { name: 'state', label: 'State', type: 'select', options: ['Pan-India', ...states] },
    { name: 'classification', label: 'MIS Classification', type: 'text' },
    { name: 'keyContacts', label: 'Key Contacts', type: 'text' },
    { name: 'email', label: 'Email', type: 'email' },
    { name: 'phone', label: 'Phone', type: 'text' },
    { name: 'relationshipStatus', label: 'Relationship Status', type: 'select', options: ['To Develop', 'Active Target', 'Registered / AVL', 'Strategic Partner', 'Dormant'] },
    { name: 'registrationStatus', label: 'Vendor Registration Status', type: 'select', options: ['Pending', 'In Progress', 'Approved', 'Renewal Due', 'Not Applicable'] },
    { name: 'ongoingProjects', label: 'Ongoing Projects', type: 'text' },
    { name: 'openEnquiries', label: 'Open Enquiries', type: 'text' },
    { name: 'orderBookCr', label: 'Order Book (₹ Cr)', type: 'number' },
    { name: 'competitors', label: 'Competitors', type: 'text' },
    { name: 'relationshipOwner', label: 'VTI Relationship Owner', type: 'text' },
    { name: 'opportunityNotes', label: 'VTI Approach / Opportunity Notes', type: 'textarea', fullWidth: true },
  ];

  return (
    <CrudModuleView<StrategicAccountRecord>
      tab="Strategic_Accounts"
      title="EPC & Strategic Account Management"
      subtitle="EPC firms, engineering consultants, technology providers, PSUs, and major industrial buyers."
      rows={db.Strategic_Accounts}
      fields={fields}
      exportFilename="VTI_Strategic_Accounts"
      recordLabel={(r) => r.companyName}
      searchKeys={(r) =>
        [r.id, r.companyName, r.accountType, r.sector, r.classification, r.opportunityNotes].join(' ')
      }
      extraRowActions={(r) => {
        const wa = sanitizePhoneForWhatsApp(r.phone);
        return (
          <>
            {onOpenIntroMail && (
              <button
                type="button"
                onClick={() =>
                  onOpenIntroMail({
                    to: r.email || '',
                    recipientName: r.keyContacts || 'Sir/Madam',
                    companyName: r.companyName,
                    entityType: 'Strategic Account',
                    templateId: 'vendor_india',
                  })
                }
                className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
                title="Send introduction mail"
              >
                <Mail className="w-3.5 h-3.5" />
              </button>
            )}
            {wa && (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                title="Message on WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </a>
            )}
          </>
        );
      }}
      extraDetailActions={(r, close) =>
        onOpenIntroMail ? (
          <button
            type="button"
            onClick={() => {
              close();
              onOpenIntroMail({
                to: r.email || '',
                recipientName: r.keyContacts || 'Sir/Madam',
                companyName: r.companyName,
                entityType: 'Strategic Account',
                templateId: 'vendor_india',
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D34] hover:bg-slate-50 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" />
            Intro Mail
          </button>
        ) : null
      }
      filters={[
        { key: 'type', label: 'Account Types', options: accountTypes, match: (r, v) => r.accountType === v },
        { key: 'sector', label: 'Sectors', options: Array.from(new Set(db.Strategic_Accounts.map((a) => a.sector).filter(Boolean))).sort(), match: (r, v) => r.sector === v },
      ]}
      columns={[
        {
          key: 'companyName',
          label: 'Company',
          render: (r) => (
            <div>
              <div className="font-semibold text-[#0B1D34]">{r.companyName}</div>
              <div className="text-[11px] text-slate-500">{r.accountType}</div>
            </div>
          ),
        },
        { key: 'sector', label: 'Sector' },
        { key: 'classification', label: 'Classification' },
        { key: 'registrationStatus', label: 'Registration' },
        { key: 'orderBookCr', label: 'Order Book', align: 'right', render: (r) => formatCr(r.orderBookCr) },
        { key: 'relationshipOwner', label: 'Owner' },
      ]}
    />
  );
};

const MiniStat: React.FC<{ label: string; value: string; sub?: string }> = ({ label, value, sub }) => (
  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
    <div className="text-[11px] text-slate-500 font-medium">{label}</div>
    <div className="font-display text-lg font-bold text-[#0B1D34] tabular-nums mt-0.5">{value}</div>
    {sub && <div className="text-[10px] text-slate-400 mt-0.5">{sub}</div>}
  </div>
);
