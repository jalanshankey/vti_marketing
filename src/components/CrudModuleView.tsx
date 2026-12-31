import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMis } from '../context/MisContext';
import { exportToCsv, exportToExcel } from '../lib/exportUtils';
import { formatDateTime } from '../shared/calculations';
import type { BaseRecord, SheetTabName } from '../shared/types';

export interface ColumnDef<T extends BaseRecord> {
  key: string;
  label: string;
  align?: 'left' | 'right';
  sortable?: boolean;
  className?: string;
  render?: (row: T) => React.ReactNode;
  exportValue?: (row: T) => unknown;
}

export interface FieldDef {
  name: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'email' | 'url';
  required?: boolean;
  options?: string[];
  placeholder?: string;
  fullWidth?: boolean;
  step?: string;
  defaultValue?: string | number;
}

export interface FilterDef<T extends BaseRecord> {
  key: string;
  label: string;
  options: string[];
  match: (row: T, value: string) => boolean;
}

interface CrudModuleViewProps<T extends BaseRecord> {
  tab: SheetTabName;
  title: string;
  subtitle: string;
  rows: T[];
  columns: ColumnDef<T>[];
  fields: FieldDef[];
  filters?: FilterDef<T>[];
  searchKeys: (row: T) => string;
  exportFilename: string;
  recordLabel?: (row: T) => string;
  allowDuplicate?: boolean;
  allowCreateOverride?: boolean;
  allowEditOverride?: boolean;
  headerExtra?: React.ReactNode;
  topSlot?: React.ReactNode;
  toolbarExtra?: React.ReactNode;
  extraRowActions?: (row: T) => React.ReactNode;
  extraDetailActions?: (row: T, close: () => void) => React.ReactNode;
  onAfterSave?: () => void;
}

export function CrudModuleView<T extends BaseRecord>({
  tab,
  title,
  subtitle,
  rows,
  columns,
  fields,
  filters = [],
  searchKeys,
  exportFilename,
  recordLabel,
  allowDuplicate = false,
  allowCreateOverride,
  allowEditOverride,
  headerExtra,
  topSlot,
  toolbarExtra,
  extraRowActions,
  extraDetailActions,
  onAfterSave,
}: CrudModuleViewProps<T>) {
  const { permissions, createRecord, updateRecord, deleteRecord, loading } = useMis();
  const canCreate = allowCreateOverride !== undefined ? allowCreateOverride : permissions.canCreate;
  const canEdit = allowEditOverride !== undefined ? allowEditOverride : permissions.canEdit;
  const canDelete = permissions.canDelete;

  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<T | null>(null);
  const [viewingRow, setViewingRow] = useState<T | null>(null);
  const [formState, setFormState] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (q && !searchKeys(row).toLowerCase().includes(q)) return false;
      for (const f of filters) {
        const val = filterValues[f.key];
        if (val && !f.match(row, val)) return false;
      }
      return true;
    });
  }, [rows, search, searchKeys, filters, filterValues]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      const av = (a as Record<string, unknown>)[sortKey];
      const bv = (b as Record<string, unknown>)[sortKey];
      if (av === bv) return 0;
      if (av === null || av === undefined || av === '') return 1;
      if (bv === null || bv === undefined || bv === '') return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
    return copy;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = sorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const openAdd = (seed?: Partial<T>) => {
    setEditingRow(null);
    const initial: Record<string, string> = {};
    for (const f of fields) {
      const sv = seed ? (seed as Record<string, unknown>)[f.name] : undefined;
      if (sv !== undefined && sv !== null) initial[f.name] = String(sv);
      else if (f.defaultValue !== undefined) initial[f.name] = String(f.defaultValue);
      else initial[f.name] = '';
    }
    setFormState(initial);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (row: T) => {
    setEditingRow(row);
    const initial: Record<string, string> = {};
    for (const f of fields) {
      const v = (row as Record<string, unknown>)[f.name];
      initial[f.name] = v === null || v === undefined ? '' : String(v);
    }
    setFormState(initial);
    setFormError(null);
    setFormOpen(true);
  };

  const handleDuplicate = (row: T) => {
    const clone = { ...row } as Record<string, unknown>;
    delete clone.id;
    delete clone.createdAt;
    delete clone.createdBy;
    delete clone.updatedAt;
    delete clone.updatedBy;
    delete clone.version;
    if (typeof clone.projectName === 'string') {
      clone.projectName = `${clone.projectName} (Copy)`;
    }
    openAdd(clone as Partial<T>);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    for (const f of fields) {
      if (f.required && !String(formState[f.name] ?? '').trim()) {
        setFormError(`${f.label} is required.`);
        return;
      }
    }
    const payload: Record<string, unknown> = {};
    for (const f of fields) {
      const raw = formState[f.name];
      if (f.type === 'number') {
        payload[f.name] = raw === '' ? null : Number(raw);
      } else {
        payload[f.name] = raw ?? '';
      }
    }

    setFormOpen(false);
    if (editingRow) {
      await updateRecord(tab, editingRow.id, payload, editingRow.version, {
        label: recordLabel ? recordLabel(editingRow) : editingRow.id,
      });
    } else {
      await createRecord(tab, payload);
    }
    onAfterSave?.();
  };

  const handleExport = (format: 'csv' | 'xlsx') => {
    const headers = [
      'ID',
      ...columns.map((c) => c.label),
      'Created By',
      'Updated At',
      'Updated By',
    ];
    const dataRows = sorted.map((r) => [
      r.id,
      ...columns.map((c) =>
        c.exportValue ? c.exportValue(r) : (r as Record<string, unknown>)[c.key] ?? ''
      ),
      r.createdBy,
      r.updatedAt,
      r.updatedBy,
    ]);
    if (format === 'csv') exportToCsv(exportFilename, headers, dataRows);
    else exportToExcel(exportFilename, tab, headers, dataRows);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0B1D34]">{title}</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {headerExtra}
          {permissions.canExport && (
            <>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                Excel
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                CSV
              </button>
            </>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => openAdd()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1D34] hover:bg-[#112B4A] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#D9A441]" />
              Add New
            </button>
          )}
        </div>
      </div>

      {topSlot}

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        {toolbarExtra}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={`Search ${title.toLowerCase()}...`}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#112B4A]"
            />
          </div>
          {filters.map((f) => (
            <select
              key={f.key}
              value={filterValues[f.key] || ''}
              onChange={(e) => {
                setFilterValues((prev) => ({ ...prev, [f.key]: e.target.value }));
                setPage(1);
              }}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#112B4A]"
            >
              <option value="">All {f.label}</option>
              {f.options.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          ))}
          {(search || Object.values(filterValues).some(Boolean)) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterValues({});
                setPage(1);
              }}
              className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th
                  onClick={() => toggleSort('id')}
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 cursor-pointer whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    ID
                    {sortKey === 'id' &&
                      (sortDir === 'asc' ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      ))}
                  </span>
                </th>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => col.sortable !== false && toggleSort(col.key)}
                    className={`px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap ${
                      col.align === 'right' ? 'text-right' : 'text-left'
                    } ${col.sortable !== false ? 'cursor-pointer hover:text-slate-800' : ''}`}
                  >
                    <span
                      className={`inline-flex items-center gap-1 ${
                        col.align === 'right' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      {col.label}
                      {sortKey === col.key &&
                        (sortDir === 'asc' ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        ))}
                    </span>
                  </th>
                ))}
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={columns.length + 2} className="px-4 py-3.5">
                      <div className="h-4 bg-slate-100 rounded w-full" />
                    </td>
                  </tr>
                ))
              ) : pageRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length + 2} className="px-6 py-12 text-center">
                    <div className="text-sm font-semibold text-slate-700">
                      {rows.length === 0
                        ? `No records in ${title} yet`
                        : 'No records match your current search or filters'}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {rows.length === 0
                        ? 'Records added here sync straight to your connected Google Spreadsheet.'
                        : 'Try clearing filters or broadening your search query.'}
                    </p>
                    {rows.length === 0 && canCreate && (
                      <button
                        type="button"
                        onClick={() => openAdd()}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1D34] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#D9A441]" />
                        Add First Record
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td className="px-4 py-3 text-[11px] font-mono text-slate-500 whitespace-nowrap align-top tabular-nums">
                      {row.id}
                    </td>
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-xs text-slate-700 align-top ${
                          col.align === 'right' ? 'text-right font-mono tabular-nums' : ''
                        } ${col.className || ''}`}
                      >
                        {col.render
                          ? col.render(row)
                          : String((row as Record<string, unknown>)[col.key] ?? '—') || '—'}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {extraRowActions?.(row)}
                        <button
                          type="button"
                          onClick={() => setViewingRow(row)}
                          className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
                          title="View details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {allowDuplicate && canCreate && (
                          <button
                            type="button"
                            onClick={() => handleDuplicate(row)}
                            className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
                            title="Duplicate record"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            className="p-1.5 rounded text-slate-400 hover:text-[#0B1D34] hover:bg-slate-100 cursor-pointer"
                            title="Edit record"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              void deleteRecord(
                                tab,
                                row.id,
                                recordLabel ? recordLabel(row) : row.id
                              )
                            }
                            className="p-1.5 rounded text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                            title="Delete record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-3 tabular-nums">
            <span>
              Showing{' '}
              <strong className="text-[#0B1D34]">
                {sorted.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, sorted.length)}
              </strong>{' '}
              of <strong className="text-[#0B1D34]">{sorted.length}</strong>
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              className="px-2 py-1 text-xs border border-slate-200 rounded bg-white"
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 font-mono tabular-nums">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded border border-slate-200 bg-white disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#071426]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1D34]">
                  {editingRow ? `Edit ${editingRow.id}` : `Add New ${title}`}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Saves directly to the &ldquo;{tab}&rdquo; worksheet in Google Sheets
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-4">
              {formError && (
                <div className="sm:col-span-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {formError}
                </div>
              )}
              {fields.map((f) => (
                <label
                  key={f.name}
                  className={f.fullWidth || f.type === 'textarea' ? 'sm:col-span-2' : ''}
                >
                  <span className="text-xs font-semibold text-slate-700">
                    {f.label}
                    {f.required && <span className="text-red-600 ml-0.5">*</span>}
                  </span>
                  {f.type === 'select' ? (
                    <select
                      value={formState[f.name] ?? ''}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, [f.name]: e.target.value }))
                      }
                      className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#112B4A]"
                    >
                      <option value="">Select {f.label}</option>
                      {(f.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={formState[f.name] ?? ''}
                      placeholder={f.placeholder}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, [f.name]: e.target.value }))
                      }
                      className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#112B4A]"
                    />
                  ) : (
                    <input
                      type={f.type}
                      step={f.step || (f.type === 'number' ? 'any' : undefined)}
                      value={formState[f.name] ?? ''}
                      placeholder={f.placeholder}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, [f.name]: e.target.value }))
                      }
                      className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#112B4A]"
                    />
                  )}
                </label>
              ))}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#0B1D34] hover:bg-[#112B4A] text-white cursor-pointer"
              >
                {editingRow ? 'Review & Save Changes' : 'Review & Add Record'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Record Detail Drawer */}
      {viewingRow && (
        <div
          className="fixed inset-0 z-50 bg-[#071426]/50 flex justify-end"
          onClick={() => setViewingRow(null)}
        >
          <div
            className="bg-white w-full max-w-lg h-full shadow-2xl border-l border-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-mono text-slate-400">
                  {tab.replace(/_/g, ' ')} · {viewingRow.id} · v{viewingRow.version}
                </div>
                <h3 className="text-base font-bold text-[#0B1D34] mt-0.5">
                  {recordLabel ? recordLabel(viewingRow) : viewingRow.id}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingRow(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 divide-y divide-slate-100">
              {fields.map((f) => {
                const v = (viewingRow as Record<string, unknown>)[f.name];
                return (
                  <div key={f.name} className="py-3 grid grid-cols-3 gap-3 text-xs">
                    <div className="text-slate-500 font-medium">{f.label}</div>
                    <div className="col-span-2 text-[#0B1D34] whitespace-pre-wrap break-words">
                      {v === null || v === undefined || String(v) === '' ? '—' : String(v)}
                    </div>
                  </div>
                );
              })}
              <div className="pt-4 mt-2 space-y-1 text-[11px] text-slate-500">
                <div>
                  Created: <span className="font-mono">{formatDateTime(viewingRow.createdAt)}</span>{' '}
                  by {viewingRow.createdBy || '—'}
                </div>
                <div>
                  Updated: <span className="font-mono">{formatDateTime(viewingRow.updatedAt)}</span>{' '}
                  by {viewingRow.updatedBy || '—'}
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2">
              {extraDetailActions?.(viewingRow, () => setViewingRow(null))}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const r = viewingRow;
                    setViewingRow(null);
                    openEdit(r);
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D34] text-white cursor-pointer"
                >
                  Edit Record
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewingRow(null)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
