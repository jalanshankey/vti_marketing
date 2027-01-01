export type UserRole =
  | 'Administrator'
  | 'Management'
  | 'Sales Manager'
  | 'Sales Engineer'
  | 'Viewer';

export type SyncState = 'Synced' | 'Updating' | 'Offline' | 'Error' | 'Disconnected';

export type SheetTabName =
  | 'Dealers'
  | 'Prospects'
  | 'Projects'
  | 'Strategic_Accounts'
  | 'Contractor_Orders'
  | 'Bid_Results'
  | 'Travel_Plans'
  | 'Visit_Reports'
  | 'Activities'
  | 'Master_Data'
  | 'Assumptions'
  | 'Users'
  | 'Audit_Log';

export type AppRoute =
  | 'dashboard'
  | 'pipeline'
  | 'dealers'
  | 'prospects'
  | 'projects'
  | 'accounts'
  | 'orders'
  | 'bids'
  | 'tenders'
  | 'travel'
  | 'visit_reports'
  | 'activities'
  | 'network_map'
  | 'intro_mail'
  | 'company_profile'
  | 'exhibitions'
  | 'reports'
  | 'admin';

export interface BaseRecord {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
  version: number;
}

export interface DealerRecord extends BaseRecord {
  companyName: string;
  city: string;
  state: string;
  territory: string;
  contactPerson: string;
  designation: string;
  mobile: string;
  email: string;
  website: string;
  businessCategory: string;
  sectorsServed: string;
  existingPortfolio: string;
  competingBrands: string;
  status: string;
  agreementType: string;
  agreementStart: string;
  agreementExpiry: string;
  annualTargetCr: number | null;
  actualSalesCr: number | null;
  openEnquiries: number | null;
  relationshipOwner: string;
  lastReviewDate: string;
  remarks: string;
}

export interface ProspectRecord extends BaseRecord {
  companyName: string;
  city: string;
  state: string;
  territory: string;
  businessCategory: string;
  contactPerson: string;
  mobile: string;
  email: string;
  website: string;
  sectorsServed: string;
  customerRelationships: string;
  existingValveBrands: string;
  businessCapability: string;
  fitRating: 'A' | 'B' | 'C';
  status: string;
  owner: string;
  verification: string;
  lastContactDate: string;
  nextFollowUpDate: string;
  meetingDetails: string;
  qualificationNotes: string;
  appointmentDecision: string;
}

export interface ProjectRecord extends BaseRecord {
  projectName: string;
  customer: string;
  epcContractor: string;
  consultant: string;
  location: string;
  state: string;
  sector: string;
  projectValueCr: number | null;
  projectStage: string;
  orderStatus: string;
  expectedCompletion: string;
  scope: string;
  valvePctOverride: number | null;
  vtiTargetPctOverride: number | null;
  potentialValveTypes: string;
  relevantVtiProducts: string;
  registrationStatus: string;
  competitorInfo: string;
  source: string;
  sourceDate: string;
  assignedEngineer: string;
  nextAction: string;
  countInPlan: 'Y' | 'N';
  parentProjectId: string;
  remarks: string;
}

export interface StrategicAccountRecord extends BaseRecord {
  companyName: string;
  accountType: string;
  location: string;
  state: string;
  sector: string;
  classification: string;
  keyContacts: string;
  email: string;
  phone: string;
  relationshipStatus: string;
  registrationStatus: string;
  ongoingProjects: string;
  openEnquiries: string;
  orderBookCr: number | null;
  competitors: string;
  relationshipOwner: string;
  opportunityNotes: string;
}

export interface ContractorOrderRecord extends BaseRecord {
  contractorName: string;
  projectName: string;
  endCustomer: string;
  location: string;
  state: string;
  sector: string;
  totalOrderValueCr: number | null;
  estValvePackageCr: number | null;
  awardDate: string;
  executionSchedule: string;
  projectStatus: string;
  vtiOpportunityCr: number | null;
  contactPerson: string;
  remarks: string;
}

export interface BidResultRecord extends BaseRecord {
  tenderRef: string;
  customer: string;
  projectName: string;
  valveDescription: string;
  quantity: string;
  estimatedValueCr: number | null;
  vtiQuotedValueCr: number | null;
  winningBidder: string;
  winningPriceCr: number | null;
  competitor: string;
  result: string;
  reason: string;
  bidDate: string;
  remarks: string;
}

export interface TravelPlanRecord extends BaseRecord {
  plannedDate: string;
  city: string;
  state: string;
  entityName: string;
  visitType: string;
  assignedEmployee: string;
  objective: string;
  contactPerson: string;
  itinerary: string;
  status: string;
  actualDate: string;
  outcome: string;
  opportunityGeneratedCr: number | null;
  estimatedExpenseInr: number | null;
  nextAction: string;
  followUpDate: string;
}

export interface VisitReportRecord extends BaseRecord {
  visitDate: string;
  customer: string;
  location: string;
  state: string;
  linkedEntityType: string;
  linkedEntityId: string;
  peopleMet: string;
  vtiAttendees: string;
  discussionSummary: string;
  technicalRequirements: string;
  commercialRequirements: string;
  projectOpportunities: string;
  competitorInfo: string;
  customerFeedback: string;
  agreedActions: string;
  responsiblePerson: string;
  followUpDate: string;
  status: string;
}

export interface ActivityRecord extends BaseRecord {
  description: string;
  linkedEntityType: string;
  linkedEntityName: string;
  assignedEmployee: string;
  priority: 'High' | 'Medium' | 'Low';
  dueDate: string;
  status: 'Pending' | 'In Progress' | 'Completed' | 'Overdue' | 'Cancelled';
  completionDate: string;
  remarks: string;
}

export interface MasterDataRecord extends BaseRecord {
  category: string;
  value: string;
  sortOrder: number;
  active: 'Y' | 'N';
  notes: string;
}

export interface AssumptionRecord extends BaseRecord {
  key: string;
  label: string;
  value: string;
  unit: string;
  description: string;
}

export interface UserAccessRecord extends BaseRecord {
  email: string;
  displayName: string;
  role: UserRole;
  territories: string;
  active: 'Y' | 'N';
  notes: string;
}

export interface AuditLogRecord extends BaseRecord {
  timestamp: string;
  actorEmail: string;
  actorName: string;
  actorRole: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'CONFIG' | 'SHEET_SYNC';
  module: string;
  recordId: string;
  summary: string;
}

export type RecordByTab = {
  Dealers: DealerRecord;
  Prospects: ProspectRecord;
  Projects: ProjectRecord;
  Strategic_Accounts: StrategicAccountRecord;
  Contractor_Orders: ContractorOrderRecord;
  Bid_Results: BidResultRecord;
  Travel_Plans: TravelPlanRecord;
  Visit_Reports: VisitReportRecord;
  Activities: ActivityRecord;
  Master_Data: MasterDataRecord;
  Assumptions: AssumptionRecord;
  Users: UserAccessRecord;
  Audit_Log: AuditLogRecord;
};

export interface VtiDatabase {
  Dealers: DealerRecord[];
  Prospects: ProspectRecord[];
  Projects: ProjectRecord[];
  Strategic_Accounts: StrategicAccountRecord[];
  Contractor_Orders: ContractorOrderRecord[];
  Bid_Results: BidResultRecord[];
  Travel_Plans: TravelPlanRecord[];
  Visit_Reports: VisitReportRecord[];
  Activities: ActivityRecord[];
  Master_Data: MasterDataRecord[];
  Assumptions: AssumptionRecord[];
  Users: UserAccessRecord[];
  Audit_Log: AuditLogRecord[];
}

export interface SyncStatusInfo {
  state: SyncState;
  lastSyncedAt: string | null;
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string | null;
  revisionHash: string | null;
  error: string | null;
  onlineUsers: OnlineUser[];
}

export interface OnlineUser {
  clientId: string;
  email: string;
  displayName: string;
  role: UserRole;
  connectedAt: string;
}

export interface ConflictPayload<T = Record<string, unknown>> {
  tab: SheetTabName;
  recordId: string;
  serverRecord: T;
  attemptedChanges: Partial<T>;
  message: string;
}

export interface AuthUserProfile {
  email: string;
  displayName: string;
  photoURL: string | null;
  role: UserRole;
  territories: string;
}

export const ROLE_PERMISSIONS: Record<
  UserRole,
  {
    canCreate: boolean;
    canEdit: boolean;
    canDelete: boolean;
    canExport: boolean;
    canManageAdmin: boolean;
    canEditUsers: boolean;
    canEditConfig: boolean;
  }
> = {
  Administrator: {
    canCreate: true,
    canEdit: true,
    canDelete: true,
    canExport: true,
    canManageAdmin: true,
    canEditUsers: true,
    canEditConfig: true,
  },
  Management: {
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canExport: true,
    canManageAdmin: false,
    canEditUsers: false,
    canEditConfig: false,
  },
  'Sales Manager': {
    canCreate: true,
    canEdit: true,
    canDelete: false,
    canExport: true,
    canManageAdmin: false,
    canEditUsers: false,
    canEditConfig: false,
  },
  'Sales Engineer': {
    canCreate: true,
    canEdit: true,
    canDelete: false,
    canExport: true,
    canManageAdmin: false,
    canEditUsers: false,
    canEditConfig: false,
  },
  Viewer: {
    canCreate: false,
    canEdit: false,
    canDelete: false,
    canExport: false,
    canManageAdmin: false,
    canEditUsers: false,
    canEditConfig: false,
  },
};
