import type {
  AssumptionRecord,
  ProjectRecord,
  VtiDatabase,
  ActivityRecord,
} from './types.js';

export interface DerivedAssumptions {
  valveSharePct: number;
  vtiTargetPct: number;
  stretchTargetPct: number;
  fiscalYear: string;
  dataCutOff: string;
}

export function getAssumptions(rows: AssumptionRecord[]): DerivedAssumptions {
  const map = new Map<string, string>();
  for (const r of rows) {
    if (r.key) map.set(r.key.trim(), String(r.value ?? '').trim());
  }
  const num = (k: string, fallback: number) => {
    const v = parseFloat(map.get(k) || '');
    return Number.isFinite(v) && v >= 0 ? v : fallback;
  };
  return {
    valveSharePct: num('valveSharePct', 2),
    vtiTargetPct: num('vtiTargetPct', 10),
    stretchTargetPct: num('stretchTargetPct', 100),
    fiscalYear: map.get('fiscalYear') || 'FY 2026-27',
    dataCutOff: map.get('dataCutOff') || '30 Dec 2026',
  };
}

export function isProjectCounted(p: ProjectRecord): boolean {
  if (String(p.countInPlan || 'Y').toUpperCase() !== 'Y') return false;
  if (p.parentProjectId && p.parentProjectId.trim().length > 0) return false;
  return true;
}

export function calcProjectOpportunities(
  p: ProjectRecord,
  assumptions: DerivedAssumptions
): {
  valvePct: number;
  targetPct: number;
  valveOpportunityCr: number | null;
  vtiTargetCr: number | null;
} {
  const valvePct =
    typeof p.valvePctOverride === 'number' && Number.isFinite(p.valvePctOverride)
      ? p.valvePctOverride
      : assumptions.valveSharePct;
  const targetPct =
    typeof p.vtiTargetPctOverride === 'number' && Number.isFinite(p.vtiTargetPctOverride)
      ? p.vtiTargetPctOverride
      : assumptions.vtiTargetPct;

  if (typeof p.projectValueCr !== 'number' || !Number.isFinite(p.projectValueCr)) {
    return { valvePct, targetPct, valveOpportunityCr: null, vtiTargetCr: null };
  }
  const valveOpportunityCr = (p.projectValueCr * valvePct) / 100;
  const vtiTargetCr = (valveOpportunityCr * targetPct) / 100;
  return { valvePct, targetPct, valveOpportunityCr, vtiTargetCr };
}

export function isActivityOverdue(a: ActivityRecord, todayIso?: string): boolean {
  if (!a.dueDate) return false;
  if (a.status === 'Completed' || a.status === 'Cancelled') return false;
  const today = (todayIso || new Date().toISOString()).slice(0, 10);
  return a.dueDate.slice(0, 10) < today;
}

export function formatCr(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `₹${new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits > 0 && Math.abs(n) < 1000 ? 2 : 0,
  }).format(n)} Cr`;
}

export function formatNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: digits }).format(n);
}

export function formatInr(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)}`;
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeDashboardTotals(db: VtiDatabase) {
  const assumptions = getAssumptions(db.Assumptions);
  const countedProjects = db.Projects.filter(isProjectCounted);
  let totalPipelineCr = 0;
  let totalValveOppCr = 0;
  let totalVtiTargetCr = 0;

  const sectorMap = new Map<
    string,
    { sector: string; count: number; pipelineCr: number; valveOppCr: number; vtiTargetCr: number }
  >();
  const stateMap = new Map<
    string,
    { state: string; projects: number; pipelineCr: number; valveOppCr: number; dealers: number; prospects: number }
  >();

  for (const p of countedProjects) {
    const calc = calcProjectOpportunities(p, assumptions);
    const val = p.projectValueCr || 0;
    const valve = calc.valveOpportunityCr || 0;
    const tgt = calc.vtiTargetCr || 0;
    totalPipelineCr += val;
    totalValveOppCr += valve;
    totalVtiTargetCr += tgt;

    const sKey = p.sector || 'Other';
    const curS = sectorMap.get(sKey) || { sector: sKey, count: 0, pipelineCr: 0, valveOppCr: 0, vtiTargetCr: 0 };
    curS.count += 1;
    curS.pipelineCr += val;
    curS.valveOppCr += valve;
    curS.vtiTargetCr += tgt;
    sectorMap.set(sKey, curS);

    const states = (p.state || 'Not stated').split('/').map((s) => s.trim()).filter(Boolean);
    for (const st of states) {
      const curSt = stateMap.get(st) || { state: st, projects: 0, pipelineCr: 0, valveOppCr: 0, dealers: 0, prospects: 0 };
      curSt.projects += 1;
      curSt.pipelineCr += val / states.length;
      curSt.valveOppCr += valve / states.length;
      stateMap.set(st, curSt);
    }
  }

  for (const d of db.Dealers) {
    const st = (d.state || '').trim();
    if (!st) continue;
    const cur = stateMap.get(st) || { state: st, projects: 0, pipelineCr: 0, valveOppCr: 0, dealers: 0, prospects: 0 };
    cur.dealers += 1;
    stateMap.set(st, cur);
  }
  for (const pr of db.Prospects) {
    const st = (pr.state || '').trim();
    if (!st) continue;
    const cur = stateMap.get(st) || { state: st, projects: 0, pipelineCr: 0, valveOppCr: 0, dealers: 0, prospects: 0 };
    cur.prospects += 1;
    stateMap.set(st, cur);
  }

  const appointedDealers = db.Dealers.filter(
    (d) => /appointed|active|provisional/i.test(d.status || '')
  ).length;
  const appointedProspects = db.Prospects.filter((p) => /appointed/i.test(p.status || '')).length;
  const pendingActivities = db.Activities.filter(
    (a) => a.status === 'Pending' || a.status === 'In Progress'
  ).length;
  const overdueActivities = db.Activities.filter((a) => isActivityOverdue(a)).length;

  const today = new Date().toISOString().slice(0, 10);
  const upcomingVisits = db.Travel_Plans.filter(
    (v) => v.status === 'Planned' && (!v.plannedDate || v.plannedDate.slice(0, 10) >= today)
  ).length;

  const totalDealerTargetCr = db.Dealers.reduce((acc, d) => acc + (d.annualTargetCr || 0), 0);
  const totalDealerSalesCr = db.Dealers.reduce((acc, d) => acc + (d.actualSalesCr || 0), 0);

  return {
    assumptions,
    countedProjectCount: countedProjects.length,
    totalProjectCount: db.Projects.length,
    totalPipelineCr,
    totalValveOppCr,
    totalVtiTargetCr,
    sectorBreakdown: Array.from(sectorMap.values()).sort((a, b) => b.vtiTargetCr - a.vtiTargetCr),
    stateBreakdown: Array.from(stateMap.values()).sort((a, b) => b.pipelineCr - a.pipelineCr),
    existingDealers: db.Dealers.length,
    appointedDealers,
    prospectCount: db.Prospects.length,
    appointedProspects,
    pendingActivities,
    overdueActivities,
    upcomingVisits,
    totalDealerTargetCr,
    totalDealerSalesCr,
  };
}
