import * as XLSX from 'xlsx';

function sanitizeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  // Prevent Excel/Sheets formula execution when opening exported CSVs
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportToCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((r) => r.map(sanitizeCsvCell).join(',')),
  ].join('\r\n');

  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: unknown[][]
) {
  const safeRows = rows.map((r) =>
    r.map((cell) => {
      if (typeof cell === 'number') return cell;
      const s = cell === null || cell === undefined ? '' : String(cell);
      return /^[=+\-@]/.test(s) ? `'${s}` : s;
    })
  );
  const ws = XLSX.utils.aoa_to_sheet([headers, ...safeRows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}
