import rawBase from './rawVtiBase.js';
import { WATER_DIVISION_TENDERS, toBidResultPayload } from './waterDivisionTenders.js';
import type {
  VtiDatabase,
  DealerRecord,
  ProspectRecord,
  ProjectRecord,
  StrategicAccountRecord,
  BidResultRecord,
  MasterDataRecord,
  AssumptionRecord,
  UserAccessRecord,
} from './types.js';

interface RawProject {
  sector: string;
  project: string;
  state: string;
  client: string;
  status: string;
  epc: string;
  value: number | null;
  valvePotential: number | null;
  minimumTarget: number | null;
  scope: string;
  date: string;
  remarks: string;
  source: string;
}

interface RawDealer {
  name: string;
  territory: string;
  city: string;
  state: string;
  status: string;
  coverage: string;
  notes: string;
}

interface RawProspect {
  name: string;
  city: string;
  state: string;
  category: string;
  fit: string;
  status: string;
  verification: string;
  notes: string;
}

interface RawContractor {
  company: string;
  segment: string;
  classification: string;
  opportunity: string;
}

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu & Kashmir', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya',
  'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];

const SECTORS = ['Water', 'Oil & Gas', 'Steel', 'Power', 'Marine', 'Chemical & Other'];

const PROJECT_STAGES = [
  'News / planning',
  'Approved, to be tendered',
  'Tendered, award not found',
  'L1 declared',
  'Recently won / awarded',
  'Ongoing',
  'Completed',
  'On Hold',
];

const DEALER_STATUSES = [
  'Existing dealer',
  'Appointed',
  'Provisional (6-month review)',
  'Active',
  'Inactive',
  'Terminated',
];

const PROSPECT_STATUSES = [
  'To qualify',
  'Contacted',
  'Meeting planned',
  'Negotiation',
  'Appointed',
  'Rejected',
  'On Hold',
];

const VISIT_TYPES = [
  'Dealer meeting',
  'Plant visit',
  'EPC / consultant meeting',
  'Customer qualification',
  'Market survey',
  'Tender follow-up',
  'Internal review',
];

const ACCOUNT_TYPES = [
  'EPC Company',
  'Engineering Consultant',
  'Contractor',
  'Technology Provider',
  'Industrial Customer',
  'Government / PSU',
];

function inferAccountType(c: RawContractor): string {
  const cls = `${c.classification} ${c.company}`.toLowerCase();
  if (cls.includes('consultant')) return 'Engineering Consultant';
  if (cls.includes('danieli') || cls.includes('sms group') || cls.includes('primetals') || cls.includes('metso')) {
    return 'Technology Provider';
  }
  if (cls.includes('bhel') || cls.includes('mecon') || cls.includes('engineers india')) {
    return 'Government / PSU';
  }
  if (cls.includes('paharpur') || cls.includes('gammon') || cls.includes('dra infracon') || cls.includes('macawber')) {
    return 'Contractor';
  }
  return 'EPC Company';
}

function normalizeProspectStatus(s: string): string {
  const trimmed = (s || '').trim();
  if (!trimmed) return 'To qualify';
  return trimmed;
}

export function buildInitialVtiDatabase(adminEmail: string, adminName: string): VtiDatabase {
  const now = new Date().toISOString();
  const audit = {
    createdAt: now,
    createdBy: adminName || adminEmail,
    updatedAt: now,
    updatedBy: adminName || adminEmail,
    version: 1,
  };

  const raw = rawBase as {
    projects: RawProject[];
    existing: RawDealer[];
    prospects: RawProspect[];
    contractors: RawContractor[];
    meta: { asOf: string; sourceWorkbook: string };
  };

  const Dealers: DealerRecord[] = raw.existing.map((d, i) => ({
    id: `DLR-${String(i + 1).padStart(4, '0')}`,
    companyName: d.name,
    city: d.city || 'Pending',
    state: d.state,
    territory: d.coverage || d.territory,
    contactPerson: 'Pending',
    designation: 'Pending',
    mobile: 'Pending',
    email: 'Pending',
    website: 'Not Available',
    businessCategory: 'Authorized Industrial Dealer',
    sectorsServed: 'Industrial Valves',
    existingPortfolio: 'Pending',
    competingBrands: 'Pending',
    status: d.status || 'Existing dealer',
    agreementType: 'Pending',
    agreementStart: '',
    agreementExpiry: '',
    annualTargetCr: null,
    actualSalesCr: null,
    openEnquiries: null,
    relationshipOwner: 'Pending',
    lastReviewDate: '',
    remarks: d.notes || '',
    ...audit,
  }));

  const Prospects: ProspectRecord[] = raw.prospects.map((p, i) => ({
    id: `PRO-${String(i + 1).padStart(4, '0')}`,
    companyName: p.name,
    city: p.city || 'Pending',
    state: p.state,
    territory: p.state,
    businessCategory: p.category || 'Pending',
    contactPerson: 'Pending',
    mobile: 'Pending',
    email: 'Pending',
    website: 'Not Available',
    sectorsServed: 'Pending',
    customerRelationships: 'Pending',
    existingValveBrands: 'Pending',
    businessCapability: 'Pending',
    fitRating: (p.fit === 'A' || p.fit === 'B' || p.fit === 'C' ? p.fit : 'B'),
    status: normalizeProspectStatus(p.status),
    owner: 'Pending',
    verification: p.verification || 'Unverified lead',
    lastContactDate: '',
    nextFollowUpDate: '',
    meetingDetails: '',
    qualificationNotes: p.notes || '',
    appointmentDecision: 'Pending',
    ...audit,
  }));

  const Projects: ProjectRecord[] = raw.projects.map((p, i) => ({
    id: `PRJ-${String(i + 1).padStart(4, '0')}`,
    projectName: p.project,
    customer: p.client || 'Not Available',
    epcContractor: p.epc || 'Pending',
    consultant: 'Pending',
    location: p.state || 'India',
    state: p.state || 'Not stated',
    sector: p.sector,
    projectValueCr: typeof p.value === 'number' ? p.value : null,
    projectStage: p.status || 'Pending',
    orderStatus: p.status || 'Pending',
    expectedCompletion: p.date || 'Pending',
    scope: p.scope || 'Core',
    valvePctOverride: null,
    vtiTargetPctOverride: null,
    potentialValveTypes: 'Pending',
    relevantVtiProducts: 'Pending',
    registrationStatus: 'Pending',
    competitorInfo: 'Not Available',
    source: p.source || 'Open source',
    sourceDate: raw.meta.asOf,
    assignedEngineer: 'Pending',
    nextAction: 'Validate procurement status',
    countInPlan: 'Y',
    parentProjectId: '',
    remarks: p.remarks || '',
    ...audit,
  }));

  const Strategic_Accounts: StrategicAccountRecord[] = raw.contractors.map((c, i) => ({
    id: `ACC-${String(i + 1).padStart(4, '0')}`,
    companyName: c.company,
    accountType: inferAccountType(c),
    location: 'India',
    state: 'Pan-India',
    sector: c.segment || 'Multi-sector',
    classification: c.classification || 'Target account',
    keyContacts: 'Pending',
    email: 'Pending',
    phone: 'Pending',
    relationshipStatus: c.classification.toLowerCase().includes('confirmed')
      ? 'Active Target'
      : 'To Develop',
    registrationStatus: 'Pending',
    ongoingProjects: 'See Project Pipeline',
    openEnquiries: 'Pending',
    orderBookCr: null,
    competitors: 'Not Available',
    relationshipOwner: 'Pending',
    opportunityNotes: c.opportunity || '',
    ...audit,
  }));

  const Master_Data: MasterDataRecord[] = [];
  let mstIdx = 1;
  const pushMaster = (category: string, values: string[]) => {
    values.forEach((value, idx) => {
      Master_Data.push({
        id: `MST-${String(mstIdx++).padStart(4, '0')}`,
        category,
        value,
        sortOrder: idx + 1,
        active: 'Y',
        notes: '',
        ...audit,
      });
    });
  };
  pushMaster('State', INDIAN_STATES);
  pushMaster('Sector', SECTORS);
  pushMaster('Project Stage', PROJECT_STAGES);
  pushMaster('Dealer Status', DEALER_STATUSES);
  pushMaster('Prospect Status', PROSPECT_STATUSES);
  pushMaster('Visit Type', VISIT_TYPES);
  pushMaster('Account Type', ACCOUNT_TYPES);
  pushMaster('Territory', ['North India', 'South India', 'East India', 'West India', 'Central India', 'North-East India', 'Pan-India']);
  pushMaster('Employee', [adminName || 'VTI Admin']);

  const Assumptions: AssumptionRecord[] = [
    {
      id: 'ASM-0001',
      key: 'valveSharePct',
      label: 'Indicative Valve Opportunity %',
      value: '2',
      unit: '%',
      description: 'Percentage of total project value assumed as valve opportunity (workbook baseline: 2%).',
      ...audit,
    },
    {
      id: 'ASM-0002',
      key: 'vtiTargetPct',
      label: 'VTI Minimum Target Share %',
      value: '10',
      unit: '%',
      description: 'Percentage of estimated valve opportunity targeted by VTI (workbook baseline: 10%).',
      ...audit,
    },
    {
      id: 'ASM-0003',
      key: 'stretchTargetPct',
      label: 'VTI Stretch Share %',
      value: '100',
      unit: '%',
      description: 'Upper-bound addressable valve package reference from workbook summary.',
      ...audit,
    },
    {
      id: 'ASM-0004',
      key: 'dataCutOff',
      label: 'Initial Workbook Cut-Off Date',
      value: raw.meta.asOf,
      unit: 'date',
      description: `Source workbook: ${raw.meta.sourceWorkbook}`,
      ...audit,
    },
    {
      id: 'ASM-0005',
      key: 'fiscalYear',
      label: 'Active Planning Period',
      value: 'FY 2026-27',
      unit: 'text',
      description: 'Default reporting period for dashboard summaries and target reviews.',
      ...audit,
    },
  ];

  const Users: UserAccessRecord[] = [
    {
      id: 'USR-0001',
      email: adminEmail,
      displayName: adminName || adminEmail.split('@')[0],
      role: 'Administrator',
      territories: 'Pan-India',
      active: 'Y',
      notes: 'Initial MIS Administrator',
      ...audit,
    },
    {
      id: 'USR-0002',
      email: 'valvetech2810@gmail.com',
      displayName: 'Valve Tech Viewer',
      role: 'Viewer',
      territories: 'Pan-India',
      active: 'Y',
      notes: 'Default read-only Viewer account',
      ...audit,
    },
  ];

  const Bid_Results: BidResultRecord[] = WATER_DIVISION_TENDERS.map((item, i) => ({
    id: `BID-${String(i + 1).padStart(4, '0')}`,
    ...toBidResultPayload(item),
    ...audit,
  }));

  return {
    Dealers,
    Prospects,
    Projects,
    Strategic_Accounts,
    Contractor_Orders: [],
    Bid_Results,
    Travel_Plans: [],
    Visit_Reports: [],
    Activities: [],
    Master_Data,
    Assumptions,
    Users,
    Audit_Log: [
      {
        id: 'AUD-0001',
        timestamp: now,
        actorEmail: adminEmail,
        actorName: adminName || adminEmail,
        actorRole: 'Administrator',
        action: 'IMPORT',
        module: 'ALL',
        recordId: 'INITIAL-WORKBOOK',
        summary: `Imported ${Projects.length} projects, ${Dealers.length} dealers, ${Prospects.length} prospects, and ${Strategic_Accounts.length} strategic accounts from VTI MIS workbook.`,
        ...audit,
      },
    ],
  };
}
