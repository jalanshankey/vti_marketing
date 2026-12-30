import type { SheetTabName } from './types.js';

export interface SheetTabSchema {
  tab: SheetTabName;
  idPrefix: string;
  columns: string[];
  numericColumns: string[];
  requiredColumns: string[];
}

const AUDIT_COLS = ['createdAt', 'createdBy', 'updatedAt', 'updatedBy', 'version'];

export const SHEET_SCHEMAS: Record<SheetTabName, SheetTabSchema> = {
  Dealers: {
    tab: 'Dealers',
    idPrefix: 'DLR',
    columns: [
      'id', 'companyName', 'city', 'state', 'territory', 'contactPerson', 'designation',
      'mobile', 'email', 'website', 'businessCategory', 'sectorsServed', 'existingPortfolio',
      'competingBrands', 'status', 'agreementType', 'agreementStart', 'agreementExpiry',
      'annualTargetCr', 'actualSalesCr', 'openEnquiries', 'relationshipOwner', 'lastReviewDate',
      'remarks', ...AUDIT_COLS,
    ],
    numericColumns: ['annualTargetCr', 'actualSalesCr', 'openEnquiries', 'version'],
    requiredColumns: ['companyName', 'state', 'territory', 'status'],
  },
  Prospects: {
    tab: 'Prospects',
    idPrefix: 'PRO',
    columns: [
      'id', 'companyName', 'city', 'state', 'territory', 'businessCategory', 'contactPerson',
      'mobile', 'email', 'website', 'sectorsServed', 'customerRelationships',
      'existingValveBrands', 'businessCapability', 'fitRating', 'status', 'owner',
      'verification', 'lastContactDate', 'nextFollowUpDate', 'meetingDetails',
      'qualificationNotes', 'appointmentDecision', ...AUDIT_COLS,
    ],
    numericColumns: ['version'],
    requiredColumns: ['companyName', 'state', 'fitRating', 'status'],
  },
  Projects: {
    tab: 'Projects',
    idPrefix: 'PRJ',
    columns: [
      'id', 'projectName', 'customer', 'epcContractor', 'consultant', 'location', 'state',
      'sector', 'projectValueCr', 'projectStage', 'orderStatus', 'expectedCompletion',
      'scope', 'valvePctOverride', 'vtiTargetPctOverride', 'potentialValveTypes',
      'relevantVtiProducts', 'registrationStatus', 'competitorInfo', 'source',
      'sourceDate', 'assignedEngineer', 'nextAction', 'countInPlan', 'parentProjectId',
      'remarks', ...AUDIT_COLS,
    ],
    numericColumns: ['projectValueCr', 'valvePctOverride', 'vtiTargetPctOverride', 'version'],
    requiredColumns: ['projectName', 'sector', 'state', 'projectStage'],
  },
  Strategic_Accounts: {
    tab: 'Strategic_Accounts',
    idPrefix: 'ACC',
    columns: [
      'id', 'companyName', 'accountType', 'location', 'state', 'sector', 'classification',
      'keyContacts', 'email', 'phone', 'relationshipStatus', 'registrationStatus',
      'ongoingProjects', 'openEnquiries', 'orderBookCr', 'competitors',
      'relationshipOwner', 'opportunityNotes', ...AUDIT_COLS,
    ],
    numericColumns: ['orderBookCr', 'version'],
    requiredColumns: ['companyName', 'sector', 'accountType'],
  },
  Contractor_Orders: {
    tab: 'Contractor_Orders',
    idPrefix: 'ORD',
    columns: [
      'id', 'contractorName', 'projectName', 'endCustomer', 'location', 'state', 'sector',
      'totalOrderValueCr', 'estValvePackageCr', 'awardDate', 'executionSchedule',
      'projectStatus', 'vtiOpportunityCr', 'contactPerson', 'remarks', ...AUDIT_COLS,
    ],
    numericColumns: ['totalOrderValueCr', 'estValvePackageCr', 'vtiOpportunityCr', 'version'],
    requiredColumns: ['contractorName', 'projectName'],
  },
  Bid_Results: {
    tab: 'Bid_Results',
    idPrefix: 'BID',
    columns: [
      'id', 'tenderRef', 'customer', 'projectName', 'valveDescription', 'quantity',
      'estimatedValueCr', 'vtiQuotedValueCr', 'winningBidder', 'winningPriceCr',
      'competitor', 'result', 'reason', 'bidDate', 'remarks', ...AUDIT_COLS,
    ],
    numericColumns: ['estimatedValueCr', 'vtiQuotedValueCr', 'winningPriceCr', 'version'],
    requiredColumns: ['tenderRef', 'customer', 'result'],
  },
  Travel_Plans: {
    tab: 'Travel_Plans',
    idPrefix: 'TRV',
    columns: [
      'id', 'plannedDate', 'city', 'state', 'entityName', 'visitType', 'assignedEmployee',
      'objective', 'contactPerson', 'itinerary', 'status', 'actualDate', 'outcome',
      'opportunityGeneratedCr', 'estimatedExpenseInr', 'nextAction', 'followUpDate',
      ...AUDIT_COLS,
    ],
    numericColumns: ['opportunityGeneratedCr', 'estimatedExpenseInr', 'version'],
    requiredColumns: ['plannedDate', 'city', 'state', 'entityName', 'visitType'],
  },
  Visit_Reports: {
    tab: 'Visit_Reports',
    idPrefix: 'VSR',
    columns: [
      'id', 'visitDate', 'customer', 'location', 'state', 'linkedEntityType',
      'linkedEntityId', 'peopleMet', 'vtiAttendees', 'discussionSummary',
      'technicalRequirements', 'commercialRequirements', 'projectOpportunities',
      'competitorInfo', 'customerFeedback', 'agreedActions', 'responsiblePerson',
      'followUpDate', 'status', ...AUDIT_COLS,
    ],
    numericColumns: ['version'],
    requiredColumns: ['visitDate', 'customer', 'discussionSummary'],
  },
  Activities: {
    tab: 'Activities',
    idPrefix: 'ACT',
    columns: [
      'id', 'description', 'linkedEntityType', 'linkedEntityName', 'assignedEmployee',
      'priority', 'dueDate', 'status', 'completionDate', 'remarks', ...AUDIT_COLS,
    ],
    numericColumns: ['version'],
    requiredColumns: ['description', 'dueDate', 'priority', 'status'],
  },
  Master_Data: {
    tab: 'Master_Data',
    idPrefix: 'MST',
    columns: ['id', 'category', 'value', 'sortOrder', 'active', 'notes', ...AUDIT_COLS],
    numericColumns: ['sortOrder', 'version'],
    requiredColumns: ['category', 'value'],
  },
  Assumptions: {
    tab: 'Assumptions',
    idPrefix: 'ASM',
    columns: ['id', 'key', 'label', 'value', 'unit', 'description', ...AUDIT_COLS],
    numericColumns: ['version'],
    requiredColumns: ['key', 'label', 'value'],
  },
  Users: {
    tab: 'Users',
    idPrefix: 'USR',
    columns: ['id', 'email', 'displayName', 'role', 'territories', 'active', 'notes', ...AUDIT_COLS],
    numericColumns: ['version'],
    requiredColumns: ['email', 'displayName', 'role'],
  },
  Audit_Log: {
    tab: 'Audit_Log',
    idPrefix: 'AUD',
    columns: [
      'id', 'timestamp', 'actorEmail', 'actorName', 'actorRole', 'action', 'module',
      'recordId', 'summary', ...AUDIT_COLS,
    ],
    numericColumns: ['version'],
    requiredColumns: ['timestamp', 'action', 'module'],
  },
};

export const ALL_SHEET_TABS: SheetTabName[] = Object.keys(SHEET_SCHEMAS) as SheetTabName[];

export const SUMMARY_TAB_NAME = 'Dashboard_Summary';

export function recordToSheetRow(
  tab: SheetTabName,
  record: Record<string, unknown>
): (string | number)[] {
  const schema = SHEET_SCHEMAS[tab];
  return schema.columns.map((col) => {
    const val = record[col];
    if (val === null || val === undefined) return '';
    if (typeof val === 'number') return Number.isFinite(val) ? val : '';
    return String(val);
  });
}

export function sheetRowToRecord<T = Record<string, unknown>>(
  tab: SheetTabName,
  row: unknown[]
): T {
  const schema = SHEET_SCHEMAS[tab];
  const obj: Record<string, unknown> = {};
  schema.columns.forEach((col, idx) => {
    const raw = row[idx];
    if (schema.numericColumns.includes(col)) {
      if (raw === '' || raw === null || raw === undefined) {
        obj[col] = col === 'version' ? 1 : null;
      } else {
        const parsed = Number(String(raw).replace(/,/g, ''));
        obj[col] = Number.isFinite(parsed) ? parsed : col === 'version' ? 1 : null;
      }
    } else {
      obj[col] = raw === null || raw === undefined ? '' : String(raw);
    }
  });
  return obj as T;
}

export function generateNextId(tab: SheetTabName, existingIds: string[]): string {
  const prefix = SHEET_SCHEMAS[tab].idPrefix;
  let maxNum = 0;
  for (const id of existingIds) {
    const m = String(id || '').match(new RegExp(`^${prefix}-(\\d+)$`));
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}
