import crypto from 'node:crypto';
import {
  ALL_SHEET_TABS,
  SHEET_SCHEMAS,
  SUMMARY_TAB_NAME,
  recordToSheetRow,
  sheetRowToRecord,
} from '../src/shared/sheetSchema.js';
import type { SheetTabName, VtiDatabase } from '../src/shared/types.js';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = (input || '').trim();
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{15,100})/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{15,100}$/.test(trimmed)) return trimmed;
  return null;
}

async function sheetsFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Google Sheets API error (${res.status})`;
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      if (body?.error?.message) msg = body.error.message;
    } catch {
      // ignore non-json body
    }
    throw new SheetsApiError(msg, res.status);
  }
  return (await res.json()) as T;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  sheetMap: Record<string, number>; // tab title -> numeric sheetId
}

export async function getSpreadsheetMeta(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMeta> {
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties?: { title?: string };
    sheets?: { properties?: { sheetId?: number; title?: string } }[];
  }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    accessToken
  );
  const sheetMap: Record<string, number> = {};
  for (const sh of data.sheets || []) {
    if (sh.properties?.title && typeof sh.properties.sheetId === 'number') {
      sheetMap[sh.properties.title] = sh.properties.sheetId;
    }
  }
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.properties?.title || 'VTI Master MIS',
    sheetMap,
  };
}

function buildSummaryValues(): (string | number)[][] {
  return [
    ['VALVE TECH INDUSTRIES (VTI) – INDIA MARKET & DEALERSHIP MIS SUMMARY', '', '', ''],
    ['Auto-calculated live from database tabs. Do not overwrite formula cells.', '', '', ''],
    ['', '', '', ''],
    ['KEY INDICATOR', 'VALUE', 'SOURCE TAB', 'NOTES'],
    ['Total Project Records', '=MAX(0,COUNTA(Projects!A2:A)-0)', 'Projects', 'All rows in Projects tab'],
    ['Counted Project Records (Y)', '=COUNTIF(Projects!X2:X,"Y")', 'Projects', 'Counted in plan without parent duplication'],
    ['Total Project Pipeline (₹ Cr)', '=SUMIFS(Projects!I2:I,Projects!X2:X,"Y",Projects!Y2:Y,"")', 'Projects', 'Excludes duplicate package rows'],
    ['Default Valve Opportunity %', '=IFERROR(VALUE(INDEX(Assumptions!D2:D,MATCH("valveSharePct",Assumptions!B2:B,0))),2)', 'Assumptions', 'Editable in Assumptions tab'],
    ['Default VTI Target Share %', '=IFERROR(VALUE(INDEX(Assumptions!D2:D,MATCH("vtiTargetPct",Assumptions!B2:B,0))),10)', 'Assumptions', 'Editable in Assumptions tab'],
    ['Indicative Valve Opportunity (₹ Cr)', '=B7*B8/100', 'Calculated', 'Formula-driven screening estimate'],
    ['Minimum VTI Target (₹ Cr)', '=B10*B9/100', 'Calculated', 'Formula-driven target estimate'],
    ['Existing / Appointed Dealers', '=COUNTA(Dealers!A2:A)', 'Dealers', 'Active dealer register'],
    ['Dealer Prospects', '=COUNTA(Prospects!A2:A)', 'Prospects', 'India prospect pipeline'],
    ['Appointed Prospects', '=COUNTIF(Prospects!P2:P,"Appointed")', 'Prospects', 'Converted to appointed status'],
    ['Strategic Accounts', '=COUNTA(Strategic_Accounts!A2:A)', 'Strategic_Accounts', 'EPCs, consultants, PSUs, tech providers'],
    ['Contractor Order Book Rows', '=COUNTA(Contractor_Orders!A2:A)', 'Contractor_Orders', 'Contractor-wise awards'],
    ['Bid Results Tracked', '=COUNTA(Bid_Results!A2:A)', 'Bid_Results', 'Tender win/loss log'],
    ['Planned Visits', '=COUNTIF(Travel_Plans!K2:K,"Planned")', 'Travel_Plans', 'Upcoming market visits'],
    ['Completed Visits', '=COUNTIF(Travel_Plans!K2:K,"Completed")', 'Travel_Plans', 'Closed visits'],
    ['Visit Reports Logged', '=COUNTA(Visit_Reports!A2:A)', 'Visit_Reports', 'Meeting logs'],
    ['Pending Activities', '=COUNTIF(Activities!H2:H,"Pending")+COUNTIF(Activities!H2:H,"In Progress")', 'Activities', 'Open follow-ups'],
    ['', '', '', ''],
    ['SECTOR BREAKDOWN (₹ Cr)', 'PROJECT COUNT', 'PIPELINE VALUE', 'EST. VALVE OPP.'],
    ['Water', '=COUNTIFS(Projects!H2:H,"Water",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=SUMIFS(Projects!I2:I,Projects!H2:H,"Water",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=C24*$B$8/100'],
    ['Oil & Gas', '=COUNTIFS(Projects!H2:H,"Oil & Gas",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=SUMIFS(Projects!I2:I,Projects!H2:H,"Oil & Gas",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=C25*$B$8/100'],
    ['Steel', '=COUNTIFS(Projects!H2:H,"Steel",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=SUMIFS(Projects!I2:I,Projects!H2:H,"Steel",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=C26*$B$8/100'],
    ['Power', '=COUNTIFS(Projects!H2:H,"Power",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=SUMIFS(Projects!I2:I,Projects!H2:H,"Power",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=C27*$B$8/100'],
    ['Marine', '=COUNTIFS(Projects!H2:H,"Marine",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=SUMIFS(Projects!I2:I,Projects!H2:H,"Marine",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=C28*$B$8/100'],
    ['Chemical & Other', '=COUNTIFS(Projects!H2:H,"Chemical & Other",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=SUMIFS(Projects!I2:I,Projects!H2:H,"Chemical & Other",Projects!X2:X,"Y",Projects!Y2:Y,"")', '=C29*$B$8/100'],
  ];
}

export async function createVtiMasterSpreadsheet(
  title: string,
  accessToken: string,
  seedData?: VtiDatabase
): Promise<SpreadsheetMeta> {
  const allSheets = [
    {
      properties: {
        title: SUMMARY_TAB_NAME,
        gridProperties: { frozenRowCount: 4, rowCount: 60, columnCount: 8 },
        tabColorStyle: { rgbColor: { red: 0.78, green: 0.57, blue: 0.18 } },
      },
    },
    ...ALL_SHEET_TABS.map((tab) => ({
      properties: {
        title: tab,
        gridProperties: {
          frozenRowCount: 1,
          columnCount: Math.max(SHEET_SCHEMAS[tab].columns.length + 2, 12),
          rowCount: Math.max((seedData?.[tab]?.length || 0) + 100, 200),
        },
        tabColorStyle: { rgbColor: { red: 0.04, green: 0.11, blue: 0.2 } },
      },
    })),
  ];

  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: { properties: { sheetId: number; title: string } }[];
  }>(`${SHEETS_BASE}`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title || 'VTI – India Market Development & Dealership MIS' },
      sheets: allSheets,
    }),
  });

  const sheetMap: Record<string, number> = {};
  for (const sh of created.sheets || []) {
    sheetMap[sh.properties.title] = sh.properties.sheetId;
  }

  // Write headers and optional initial workbook rows using RAW (prevents formula injection on text fields)
  const rawDataPayload = ALL_SHEET_TABS.map((tab) => {
    const header = SHEET_SCHEMAS[tab].columns;
    const rows = seedData
      ? (seedData[tab] as unknown as Record<string, unknown>[]).map((r) =>
          recordToSheetRow(tab, r)
        )
      : [];
    return {
      range: `'${tab}'!A1`,
      values: [header, ...rows],
    };
  });

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(created.spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: rawDataPayload,
      }),
    }
  );

  // Write formula-driven Dashboard_Summary tab using USER_ENTERED
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(created.spreadsheetId)}/values/${encodeURIComponent(`'${SUMMARY_TAB_NAME}'!A1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: buildSummaryValues() }),
    }
  );

  // Apply bold navy header formatting to all tabs
  const formatRequests: Record<string, unknown>[] = ALL_SHEET_TABS.map((tab) => ({
    repeatCell: {
      range: {
        sheetId: sheetMap[tab],
        startRowIndex: 0,
        endRowIndex: 1,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.043, green: 0.114, blue: 0.204 },
          textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat)',
    },
  }));
  formatRequests.push({
    repeatCell: {
      range: {
        sheetId: sheetMap[SUMMARY_TAB_NAME],
        startRowIndex: 0,
        endRowIndex: 1,
        startColumnIndex: 0,
        endColumnIndex: 4,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 0.043, green: 0.114, blue: 0.204 },
          textFormat: { bold: true, fontSize: 12, foregroundColor: { red: 1, green: 1, blue: 1 } },
        },
      },
      fields: 'userEnteredFormat(backgroundColor,textFormat)',
    },
  });

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(created.spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests: formatRequests }),
    }
  ).catch(() => {
    // Non-fatal formatting failure
  });

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties.title,
    sheetMap,
  };
}

export async function ensureMissingTabs(
  spreadsheetId: string,
  accessToken: string
): Promise<SpreadsheetMeta> {
  const meta = await getSpreadsheetMeta(spreadsheetId, accessToken);
  const missingTabs = ALL_SHEET_TABS.filter((t) => !(t in meta.sheetMap));
  const missingSummary = !(SUMMARY_TAB_NAME in meta.sheetMap);

  if (missingTabs.length > 0 || missingSummary) {
    const requests: Record<string, unknown>[] = [];
    if (missingSummary) {
      requests.push({
        addSheet: {
          properties: {
            title: SUMMARY_TAB_NAME,
            gridProperties: { frozenRowCount: 4, rowCount: 60, columnCount: 8 },
          },
        },
      });
    }
    for (const tab of missingTabs) {
      requests.push({
        addSheet: {
          properties: {
            title: tab,
            gridProperties: {
              frozenRowCount: 1,
              columnCount: Math.max(SHEET_SCHEMAS[tab].columns.length + 2, 12),
            },
          },
        },
      });
    }
    await sheetsFetch(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ requests }),
    });

    if (missingTabs.length > 0) {
      await sheetsFetch(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: missingTabs.map((tab) => ({
              range: `'${tab}'!A1`,
              values: [SHEET_SCHEMAS[tab].columns],
            })),
          }),
        }
      );
    }
    if (missingSummary) {
      await sheetsFetch(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${SUMMARY_TAB_NAME}'!A1`)}?valueInputOption=USER_ENTERED`,
        accessToken,
        {
          method: 'PUT',
          body: JSON.stringify({ values: buildSummaryValues() }),
        }
      );
    }
    return getSpreadsheetMeta(spreadsheetId, accessToken);
  }
  return meta;
}

export function hashObject(val: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(val)).digest('hex').slice(0, 16);
}

export async function readAllTabs(
  spreadsheetId: string,
  accessToken: string
): Promise<{
  data: VtiDatabase;
  revisionHash: string;
  tabHashes: Record<SheetTabName, string>;
  meta: SpreadsheetMeta;
}> {
  const meta = await getSpreadsheetMeta(spreadsheetId, accessToken);
  const existingTabs = ALL_SHEET_TABS.filter((t) => t in meta.sheetMap);

  const emptyDb: VtiDatabase = {
    Dealers: [],
    Prospects: [],
    Projects: [],
    Strategic_Accounts: [],
    Contractor_Orders: [],
    Bid_Results: [],
    Travel_Plans: [],
    Visit_Reports: [],
    Activities: [],
    Master_Data: [],
    Assumptions: [],
    Users: [],
    Audit_Log: [],
  };
  const tabHashes = {} as Record<SheetTabName, string>;

  if (existingTabs.length > 0) {
    const query = existingTabs
      .map((t) => `ranges=${encodeURIComponent(`'${t}'!A1:ZZ`)}`)
      .join('&');
    const res = await sheetsFetch<{
      valueRanges?: { range?: string; values?: unknown[][] }[];
    }>(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchGet?${query}`, accessToken);

    existingTabs.forEach((tab, idx) => {
      const values = res.valueRanges?.[idx]?.values || [];
      const rows = values.slice(1).filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
      const parsed = rows.map((r) => sheetRowToRecord(tab, r));
      // Ensure every row read from Sheets (including rows typed directly in Google Sheets!) has a usable id & version
      const prefix = SHEET_SCHEMAS[tab].idPrefix;
      parsed.forEach((rec, i) => {
        const obj = rec as Record<string, unknown>;
        if (!obj.id || String(obj.id).trim() === '') {
          obj.id = `${prefix}-SH${String(i + 2).padStart(4, '0')}`;
        }
        if (typeof obj.version !== 'number' || !Number.isFinite(obj.version)) {
          obj.version = 1;
        }
      });
      (emptyDb[tab] as unknown[]) = parsed;
      tabHashes[tab] = hashObject(rows);
    });
  }

  for (const t of ALL_SHEET_TABS) {
    if (!tabHashes[t]) tabHashes[t] = hashObject([]);
  }

  const revisionHash = hashObject(tabHashes);
  return { data: emptyDb, revisionHash, tabHashes, meta };
}

export async function readTabRowsWithRowNumbers(
  spreadsheetId: string,
  tab: SheetTabName,
  accessToken: string
): Promise<{ rowNumber: number; record: Record<string, unknown> }[]> {
  const res = await sheetsFetch<{ values?: unknown[][] }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${tab}'!A1:ZZ`)}`,
    accessToken
  );
  const values = res.values || [];
  const results: { rowNumber: number; record: Record<string, unknown> }[] = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    if (!Array.isArray(r) || !r.some((c) => String(c ?? '').trim() !== '')) continue;
    const rec = sheetRowToRecord<Record<string, unknown>>(tab, r);
    const prefix = SHEET_SCHEMAS[tab].idPrefix;
    if (!rec.id || String(rec.id).trim() === '') {
      rec.id = `${prefix}-SH${String(i + 1).padStart(4, '0')}`;
    }
    if (typeof rec.version !== 'number' || !Number.isFinite(rec.version)) {
      rec.version = 1;
    }
    results.push({ rowNumber: i + 1, record: rec });
  }
  return results;
}

export async function appendSheetRow(
  spreadsheetId: string,
  tab: SheetTabName,
  record: Record<string, unknown>,
  accessToken: string
): Promise<void> {
  const row = recordToSheetRow(tab, record);
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${tab}'!A1`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

export async function updateSheetRow(
  spreadsheetId: string,
  tab: SheetTabName,
  rowNumber: number,
  record: Record<string, unknown>,
  accessToken: string
): Promise<void> {
  const row = recordToSheetRow(tab, record);
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${tab}'!A${rowNumber}`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

export async function deleteSheetRow(
  spreadsheetId: string,
  sheetId: number,
  rowNumber: number,
  accessToken: string
): Promise<void> {
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: rowNumber - 1,
                endIndex: rowNumber,
              },
            },
          },
        ],
      }),
    }
  );
}

export async function populateTabWithRows(
  spreadsheetId: string,
  tab: SheetTabName,
  records: Record<string, unknown>[],
  accessToken: string
): Promise<void> {
  const header = SHEET_SCHEMAS[tab].columns;
  const rows = records.map((r) => recordToSheetRow(tab, r));
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${tab}'!A1`)}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [header, ...rows] }),
    }
  );
}
