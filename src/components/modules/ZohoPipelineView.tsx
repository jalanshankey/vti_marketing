import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  FolderKanban,
  Mail,
  MessageCircle,
  Plus,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useMis } from '../../context/MisContext';
import {
  calcProjectOpportunities,
  formatCr,
  formatShortDate,
  getAssumptions,
  isActivityOverdue,
  isProjectCounted,
} from '../../shared/calculations';
import type { ActivityRecord, ProjectRecord, ProspectRecord } from '../../shared/types';
import { sanitizePhoneForWhatsApp } from '../../shared/vtiCompanyProfile';
import type { IntroMailPrefill } from '../IntroMailComposer';

type SubView = 'projects' | 'prospects' | 'my_day';

const DEFAULT_PROJECT_STAGES = [
  'Proposed',
  'Tender / Bidding',
  'Ongoing',
  'Awarded',
  'Completed',
  'On Hold',
];

const DEFAULT_PROSPECT_STATUSES = [
  'To qualify',
  'Contacted',
  'Meeting planned',
  'Negotiation',
  'Appointed',
  'On Hold',
  'Rejected',
];

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(baseIso || new Date().toISOString().slice(0, 10));
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return fallback.toISOString().slice(0, 10);
  }
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const ZohoPipelineView: React.FC<{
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
    setRoute,
  } = useMis();

  const [view, setView] = useState<SubView>('projects');
  const [projectSearch, setProjectSearch] = useState('');
  const [projectSector, setProjectSector] = useState('All');
  const [prospectSearch, setProspectSearch] = useState('');
  const [prospectFit, setProspectFit] = useState<'All' | 'A' | 'B' | 'C'>('All');

  // Quick Add Task state
  const todayIso = new Date().toISOString().slice(0, 10);
  const in7DaysIso = addDaysIso(todayIso, 7);
  const [taskDesc, setTaskDesc] = useState('');
  const [taskEntityType, setTaskEntityType] = useState('Prospect');
  const [taskEntityName, setTaskEntityName] = useState('');
  const [taskPriority, setTaskPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [taskDueDate, setTaskDueDate] = useState(todayIso);
  const [addingTask, setAddingTask] = useState(false);

  const assumptions = useMemo(() => getAssumptions(db.Assumptions), [db.Assumptions]);
  const sectors = getMasterList('Sector', ['Water', 'Oil & Gas', 'Steel', 'Power', 'Marine', 'Chemical & Other']);

  const projectStages = useMemo(() => {
    const base = getMasterList('Project Stage', DEFAULT_PROJECT_STAGES);
    const extras = Array.from(
      new Set(db.Projects.map((p) => (p.projectStage || '').trim()).filter(Boolean))
    ).filter((s) => !base.includes(s));
    return [...base, ...extras];
  }, [db.Projects, getMasterList]);

  const prospectStatuses = useMemo(() => {
    const base = getMasterList('Prospect Status', DEFAULT_PROSPECT_STATUSES);
    const extras = Array.from(
      new Set(db.Prospects.map((p) => (p.status || '').trim()).filter(Boolean))
    ).filter((s) => !base.includes(s));
    return [...base, ...extras];
  }, [db.Prospects, getMasterList]);

  const filteredProjects = useMemo(() => {
    const q = projectSearch.trim().toLowerCase();
    return db.Projects.filter((p) => {
      if (projectSector !== 'All' && p.sector !== projectSector) return false;
      if (!q) return true;
      return [p.id, p.projectName, p.customer, p.epcContractor, p.state, p.assignedEngineer]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [db.Projects, projectSearch, projectSector]);

  const filteredProspects = useMemo(() => {
    const q = prospectSearch.trim().toLowerCase();
    return db.Prospects.filter((p) => {
      if (prospectFit !== 'All' && p.fitRating !== prospectFit) return false;
      if (!q) return true;
      return [p.id, p.companyName, p.city, p.state, p.contactPerson, p.owner]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [db.Prospects, prospectFit, prospectSearch]);

  const myDayData = useMemo(() => {
    const openActivities = db.Activities.filter(
      (a) => a.status !== 'Completed' && a.status !== 'Cancelled'
    );
    const overdue = openActivities.filter((a) => isActivityOverdue(a));
    const dueToday = openActivities.filter(
      (a) => !isActivityOverdue(a) && a.dueDate && a.dueDate.slice(0, 10) === todayIso
    );
    const upcoming = openActivities
      .filter((a) => {
        const d = (a.dueDate || '').slice(0, 10);
        return d > todayIso && d <= in7DaysIso;
      })
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

    const dueProspects = db.Prospects.filter((p) => {
      const d = (p.nextFollowUpDate || '').slice(0, 10);
      return d && d <= in7DaysIso && p.status !== 'Appointed' && p.status !== 'Rejected';
    }).sort((a, b) => (a.nextFollowUpDate || '').localeCompare(b.nextFollowUpDate || ''));

    return { overdue, dueToday, upcoming, dueProspects };
  }, [db.Activities, db.Prospects, in7DaysIso, todayIso]);

  const openMail = (prefill: IntroMailPrefill) => {
    if (onOpenIntroMail) {
      onOpenIntroMail(prefill);
    } else {
      setRoute('intro_mail');
    }
  };

  const handleMoveProjectStage = async (project: ProjectRecord, nextStage: string) => {
    if (!permissions.canEdit || !nextStage || nextStage === project.projectStage) return;
    await updateRecord(
      'Projects',
      project.id,
      { projectStage: nextStage },
      project.version,
      { skipConfirm: true, label: project.projectName }
    );
  };

  const handleMoveProspectStatus = async (prospect: ProspectRecord, nextStatus: string) => {
    if (!permissions.canEdit || !nextStatus || nextStatus === prospect.status) return;
    await updateRecord(
      'Prospects',
      prospect.id,
      { status: nextStatus },
      prospect.version,
      { skipConfirm: true, label: prospect.companyName }
    );
  };

  const handleConvertProspect = (prospect: ProspectRecord) => {
    if (!permissions.canCreate || !permissions.canEdit) return;
    requestConfirm({
      title: `Convert "${prospect.companyName}" to Dealer?`,
      description:
        'This creates a new record in the Dealer Register, marks this prospect as Appointed (Approved), and logs a completion entry in the Activity Tracker.',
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
      },
    });
  };

  const handleCompleteTask = async (task: ActivityRecord) => {
    if (!permissions.canEdit) return;
    await updateRecord(
      'Activities',
      task.id,
      { status: 'Completed', completionDate: todayIso },
      task.version,
      { skipConfirm: true, label: task.description }
    );
  };

  const handleSnoozeTask = async (task: ActivityRecord, days = 2) => {
    if (!permissions.canEdit) return;
    const base = task.dueDate && task.dueDate.slice(0, 10) >= todayIso ? task.dueDate.slice(0, 10) : todayIso;
    await updateRecord(
      'Activities',
      task.id,
      { dueDate: addDaysIso(base, days), status: 'Pending' },
      task.version,
      { skipConfirm: true, label: task.description }
    );
  };

  const handleQuickAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permissions.canCreate || !taskDesc.trim() || addingTask) return;
    setAddingTask(true);
    try {
      await createRecord(
        'Activities',
        {
          description: taskDesc.trim(),
          linkedEntityType: taskEntityType,
          linkedEntityName: taskEntityName.trim() || 'General',
          assignedEmployee: userProfile.displayName,
          priority: taskPriority,
          dueDate: taskDueDate || todayIso,
          status: 'Pending',
          completionDate: '',
          remarks: 'Added from My Day queue',
        },
        true
      );
      setTaskDesc('');
      setTaskEntityName('');
      setTaskDueDate(todayIso);
    } finally {
      setAddingTask(false);
    }
  };

  const openAlertsCount = myDayData.overdue.length + myDayData.dueToday.length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--brand-primary)]">
            Kanban Pipeline &amp; My Day
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Visual deal stages, dealer prospect conversion, WhatsApp &amp; intro mail actions, and daily follow-up queues synced to Google Sheets.
          </p>
        </div>

        {/* Segmented Switcher */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setView('projects')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              view === 'projects'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderKanban className="w-3.5 h-3.5" />
            Projects ({db.Projects.length})
          </button>
          <button
            type="button"
            onClick={() => setView('prospects')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              view === 'prospects'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            Prospects ({db.Prospects.length})
          </button>
          <button
            type="button"
            onClick={() => setView('my_day')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              view === 'my_day'
                ? 'bg-[var(--brand-primary)] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CalendarClock className="w-3.5 h-3.5" />
            My Day ({openAlertsCount})
          </button>
        </div>
      </div>

      {/* PROJECTS KANBAN */}
      {view === 'projects' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Filter projects by name, client, EPC, state, engineer..."
              className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
            <select
              value={projectSector}
              onChange={(e) => setProjectSector(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="All">All Sectors</option>
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-3 -mx-1 px-1">
            {projectStages.map((stage) => {
              const items = filteredProjects.filter(
                (p) => (p.projectStage || 'Ongoing') === stage
              );
              let pipelineSum = 0;
              let valveSum = 0;
              items.forEach((p) => {
                if (!isProjectCounted(p)) return;
                pipelineSum += p.projectValueCr || 0;
                valveSum += calcProjectOpportunities(p, assumptions).valveOpportunityCr || 0;
              });

              return (
                <div
                  key={stage}
                  className="w-[290px] shrink-0 bg-slate-50/90 border border-slate-200 rounded-xl flex flex-col max-h-[calc(100vh-260px)]"
                >
                  <div className="px-3.5 py-3 border-b border-slate-200 bg-white rounded-t-xl space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold text-[var(--brand-primary)] truncate">
                        {stage}
                      </h3>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {items.length}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      Pipeline {formatCr(pipelineSum)} · Valve {formatCr(valveSum)}
                    </div>
                  </div>
                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {items.length === 0 ? (
                      <div className="text-[11px] text-slate-400 text-center py-6">
                        No projects
                      </div>
                    ) : (
                      items.map((p) => {
                        const opp = calcProjectOpportunities(p, assumptions);
                        return (
                          <div
                            key={p.id}
                            className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 hover:border-slate-300 transition-colors"
                          >
                            <div>
                              <div className="text-xs font-semibold text-[var(--brand-primary)] leading-snug">
                                {p.projectName}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                                {p.customer || '—'} · {p.state || 'India'}
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 pt-1 border-t border-slate-100 tabular-nums">
                              <span>{formatCr(p.projectValueCr)}</span>
                              <span className="text-slate-400">
                                Valve {formatCr(opp.valveOpportunityCr)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                              <span className="truncate">{p.sector}</span>
                              <span className="truncate text-slate-400">
                                {p.assignedEngineer || 'Unassigned'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                              {permissions.canEdit ? (
                                <select
                                  value={p.projectStage || stage}
                                  onChange={(e) => void handleMoveProjectStage(p, e.target.value)}
                                  className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-slate-200 rounded bg-slate-50 text-slate-700"
                                  aria-label={`Move ${p.projectName} stage`}
                                >
                                  {projectStages.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                                  <ArrowRightLeft className="w-3 h-3" /> Read-only
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  openMail({
                                    companyName: p.customer || p.projectName,
                                    entityType: 'Project',
                                    templateId: 'project_followup',
                                    customNote: `Regarding valve requirements for ${p.projectName} (${p.state}).`,
                                  })
                                }
                                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-[var(--brand-primary)] hover:bg-slate-50 cursor-pointer shrink-0"
                                title="Send introduction mail"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PROSPECTS KANBAN */}
      {view === 'prospects' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={prospectSearch}
              onChange={(e) => setProspectSearch(e.target.value)}
              placeholder="Filter prospects by company, city, state, contact, owner..."
              className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
            <div className="flex items-center gap-1">
              {(['All', 'A', 'B', 'C'] as const).map((fit) => (
                <button
                  key={fit}
                  type="button"
                  onClick={() => setProspectFit(fit)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    prospectFit === fit
                      ? 'bg-[var(--brand-primary)] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {fit === 'All' ? 'All Fit' : `Fit ${fit}`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-3 -mx-1 px-1">
            {prospectStatuses.map((status) => {
              const items = filteredProspects.filter(
                (p) => (p.status || 'To qualify') === status
              );
              return (
                <div
                  key={status}
                  className="w-[290px] shrink-0 bg-slate-50/90 border border-slate-200 rounded-xl flex flex-col max-h-[calc(100vh-260px)]"
                >
                  <div className="px-3.5 py-3 border-b border-slate-200 bg-white rounded-t-xl flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-[var(--brand-primary)] truncate">
                      {status}
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                    {items.length === 0 ? (
                      <div className="text-[11px] text-slate-400 text-center py-6">
                        No prospects
                      </div>
                    ) : (
                      items.map((p) => {
                        const waDigits = sanitizePhoneForWhatsApp(p.mobile);
                        const followUp = (p.nextFollowUpDate || '').slice(0, 10);
                        const isOverdue = followUp && followUp < todayIso && p.status !== 'Appointed';
                        return (
                          <div
                            key={p.id}
                            className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 hover:border-slate-300 transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[var(--brand-primary)] leading-snug">
                                  {p.companyName}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {[p.city, p.state].filter(Boolean).join(', ') || '—'}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-mono font-bold shrink-0 ${
                                  p.fitRating === 'A'
                                    ? 'text-emerald-700'
                                    : p.fitRating === 'B'
                                      ? 'text-amber-700'
                                      : 'text-slate-400'
                                }`}
                              >
                                {p.fitRating}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                              <span className="truncate">{p.contactPerson || 'No contact'}</span>
                              <span className="truncate text-slate-400">{p.owner || 'Unassigned'}</span>
                            </div>
                            {followUp && (
                              <div
                                className={`text-[11px] tabular-nums ${
                                  isOverdue ? 'text-red-700 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                Follow-up: {formatShortDate(followUp)}
                              </div>
                            )}
                            <div className="flex items-center gap-1.5 pt-1.5 border-t border-slate-100">
                              {permissions.canEdit ? (
                                <select
                                  value={p.status || status}
                                  onChange={(e) => void handleMoveProspectStatus(p, e.target.value)}
                                  className="flex-1 min-w-0 px-2 py-1 text-[11px] border border-slate-200 rounded bg-slate-50 text-slate-700"
                                  aria-label={`Move ${p.companyName} status`}
                                >
                                  {prospectStatuses.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="flex-1 text-[10px] text-slate-400">Read-only</span>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  openMail({
                                    to: p.email || '',
                                    recipientName: p.contactPerson || 'Sir/Madam',
                                    companyName: p.companyName,
                                    entityType: 'Prospect',
                                    templateId: 'dealership_invite',
                                  })
                                }
                                className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-[var(--brand-primary)] hover:bg-slate-50 cursor-pointer shrink-0"
                                title="Send intro mail"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </button>
                              {waDigits && (
                                <a
                                  href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                                    `Greetings from VTI Group (Valve Tech Industries). We would like to connect with ${p.companyName} regarding our authorized dealership partnership.`
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 rounded border border-slate-200 text-emerald-700 hover:bg-emerald-50 shrink-0"
                                  title="Message on WhatsApp"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </a>
                              )}
                            </div>
                            {p.status !== 'Appointed' && permissions.canCreate && permissions.canEdit && (
                              <button
                                type="button"
                                onClick={() => handleConvertProspect(p)}
                                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-[11px] font-semibold cursor-pointer transition-colors"
                              >
                                <UserPlus className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
                                Convert to Dealer
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MY DAY & FOLLOW-UPS */}
      {view === 'my_day' && (
        <div className="space-y-5">
          {/* Quick Add Task */}
          {permissions.canCreate && (
            <form
              onSubmit={(e) => void handleQuickAddTask(e)}
              className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
            >
              <label className="md:col-span-4">
                <span className="text-[11px] font-semibold text-slate-600">Quick Follow-Up Task</span>
                <input
                  type="text"
                  required
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Call procurement head, share catalogue PDF..."
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
                />
              </label>
              <label className="md:col-span-2">
                <span className="text-[11px] font-semibold text-slate-600">Entity Type</span>
                <select
                  value={taskEntityType}
                  onChange={(e) => setTaskEntityType(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option>Prospect</option>
                  <option>Dealer</option>
                  <option>Project</option>
                  <option>Strategic Account</option>
                  <option>General</option>
                </select>
              </label>
              <label className="md:col-span-2">
                <span className="text-[11px] font-semibold text-slate-600">Company / Name</span>
                <input
                  type="text"
                  value={taskEntityName}
                  onChange={(e) => setTaskEntityName(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </label>
              <label className="md:col-span-1">
                <span className="text-[11px] font-semibold text-slate-600">Priority</span>
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as 'High' | 'Medium' | 'Low')}
                  className="mt-1 w-full px-2 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </label>
              <label className="md:col-span-2">
                <span className="text-[11px] font-semibold text-slate-600">Due Date</span>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="mt-1 w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </label>
              <button
                type="submit"
                disabled={addingTask || !taskDesc.trim()}
                className="md:col-span-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer h-[34px]"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
                Add
              </button>
            </form>
          )}

          {/* Queue Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <TaskBucket
              title="Overdue Tasks"
              tone="red"
              items={myDayData.overdue}
              canEdit={permissions.canEdit}
              onComplete={(t) => void handleCompleteTask(t)}
              onSnooze={(t) => void handleSnoozeTask(t, 2)}
            />
            <TaskBucket
              title="Due Today"
              tone="amber"
              items={myDayData.dueToday}
              canEdit={permissions.canEdit}
              onComplete={(t) => void handleCompleteTask(t)}
              onSnooze={(t) => void handleSnoozeTask(t, 2)}
            />
            <TaskBucket
              title="Upcoming 7 Days"
              tone="slate"
              items={myDayData.upcoming}
              canEdit={permissions.canEdit}
              onComplete={(t) => void handleCompleteTask(t)}
              onSnooze={(t) => void handleSnoozeTask(t, 2)}
            />

            {/* Prospect Follow-Ups Due */}
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <h3 className="text-xs font-bold text-[var(--brand-primary)]">
                  Dealer Prospect Follow-Ups Due (Next 7 Days)
                </h3>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {myDayData.dueProspects.length}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                {myDayData.dueProspects.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No dealer prospect follow-ups due this week.
                  </div>
                ) : (
                  myDayData.dueProspects.map((p) => {
                    const waDigits = sanitizePhoneForWhatsApp(p.mobile);
                    const overdue = (p.nextFollowUpDate || '').slice(0, 10) < todayIso;
                    return (
                      <div key={p.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--brand-primary)] truncate">
                            {p.companyName}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {p.status} · {p.owner || 'Unassigned'} ·{' '}
                            <span className={overdue ? 'text-red-700 font-semibold' : ''}>
                              {formatShortDate(p.nextFollowUpDate)}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              openMail({
                                to: p.email || '',
                                recipientName: p.contactPerson || 'Sir/Madam',
                                companyName: p.companyName,
                                entityType: 'Prospect',
                                templateId: 'dealership_invite',
                              })
                            }
                            className="p-1.5 rounded border border-slate-200 text-slate-600 hover:text-[var(--brand-primary)] hover:bg-slate-50 cursor-pointer"
                            title="Send intro mail"
                          >
                            <Mail className="w-3.5 h-3.5" />
                          </button>
                          {waDigits && (
                            <a
                              href={`https://wa.me/${waDigits}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded border border-slate-200 text-emerald-700 hover:bg-emerald-50"
                              title="WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const TaskBucket: React.FC<{
  title: string;
  tone: 'red' | 'amber' | 'slate';
  items: ActivityRecord[];
  canEdit: boolean;
  onComplete: (task: ActivityRecord) => void;
  onSnooze: (task: ActivityRecord) => void;
}> = ({ title, tone, items, canEdit, onComplete, onSnooze }) => {
  const headerAccent =
    tone === 'red'
      ? 'text-red-800 bg-red-50/80 border-red-200'
      : tone === 'amber'
        ? 'text-amber-900 bg-amber-50/80 border-amber-200'
        : 'text-[var(--brand-primary)] bg-slate-50 border-slate-200';

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
      <div className={`px-4 py-3 border-b flex items-center justify-between ${headerAccent}`}>
        <h3 className="text-xs font-bold">{title}</h3>
        <span className="text-xs font-mono tabular-nums">{items.length}</span>
      </div>
      <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
        {items.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            All clear — nothing in this queue.
          </div>
        ) : (
          items.map((task) => (
            <div key={task.id} className="px-4 py-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--brand-primary)] leading-snug">
                  {task.description}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {task.linkedEntityType}: {task.linkedEntityName || '—'} · Due{' '}
                  {formatShortDate(task.dueDate)} · {task.priority} priority
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onComplete(task)}
                    className="p-1.5 rounded border border-slate-200 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                    title="Mark completed"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSnooze(task)}
                    className="p-1.5 rounded border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                    title="Snooze +2 days"
                  >
                    <Clock className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};
