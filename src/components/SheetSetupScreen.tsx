import React, { useState } from 'react';
import { FileSpreadsheet, Link2, PlusCircle, LogOut } from 'lucide-react';
import { useMis } from '../context/MisContext';
import { logout } from '../lib/auth';
import { BrandLogo } from './BrandLogo';

export const SheetSetupScreen: React.FC = () => {
  const { createSpreadsheet, connectSpreadsheet, userProfile, branding } = useMis();
  const [title, setTitle] = useState('VTI – India Market Development & Dealership MIS');
  const [importWorkbook, setImportWorkbook] = useState(true);
  const [existingId, setExistingId] = useState('');
  const [busy, setBusy] = useState<'create' | 'connect' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy('create');
    try {
      await createSpreadsheet(title.trim(), importWorkbook);
    } catch (err) {
      setError((err as Error).message || 'Failed to create spreadsheet.');
    } finally {
      setBusy(null);
    }
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!existingId.trim()) {
      setError('Paste a valid Google Spreadsheet URL or ID.');
      return;
    }
    setError(null);
    setBusy('connect');
    try {
      await connectSpreadsheet(existingId.trim());
    } catch (err) {
      setError((err as Error).message || 'Failed to connect spreadsheet.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--brand-canvas)] flex flex-col">
      <header className="h-16 bg-[var(--brand-surface)] border-b border-slate-200 px-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo branding={branding} size="sm" />
          <span className="text-slate-300">|</span>
          <span className="text-sm font-medium text-slate-600">
            Google Sheets Database Setup
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xs text-slate-600 hidden sm:inline">
            {userProfile.displayName} · {userProfile.email}
          </span>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-md border border-slate-200 bg-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-12">
        <div className="mb-8">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#C8922E]">
            First-Time Connection
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-[#0B1D34]">
            Connect your central Google Spreadsheet
          </h1>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl leading-relaxed">
            VTI MIS stores all dealers, prospects, projects, strategic accounts, order
            books, bid results, travel plans, visit reports, activities, master data,
            and audit logs directly inside Google Sheets as the single source of truth.
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Option 1: Create new master sheet */}
          <form
            onSubmit={handleCreate}
            className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-lg bg-[#0B1D34] text-[#D9A441] flex items-center justify-center mb-4">
                <PlusCircle className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-[#0B1D34]">
                Create new VTI Master Sheet
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Automatically creates a structured Google Spreadsheet with all 13
                module tabs, frozen headers, audit columns, and a live formula-driven
                Dashboard Summary tab.
              </p>

              <label className="block mt-5">
                <span className="text-xs font-semibold text-slate-700">
                  Spreadsheet Title
                </span>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#112B4A]"
                />
              </label>

              <label className="mt-4 flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={importWorkbook}
                  onChange={(e) => setImportWorkbook(e.target.checked)}
                  className="mt-1 rounded border-slate-300 accent-[#0B1D34]"
                />
                <span className="text-xs text-slate-700 leading-relaxed">
                  Import initial VTI MIS workbook records (156 projects, 5 existing
                  dealers, 30 prospects, 20 strategic accounts, baseline assumptions &amp;
                  master data).
                </span>
              </label>
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="mt-6 w-full py-2.5 px-4 rounded-lg bg-[#0B1D34] hover:bg-[#112B4A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {busy === 'create' ? 'Creating Spreadsheet...' : 'Create Master Spreadsheet'}
            </button>
          </form>

          {/* Option 2: Connect existing */}
          <form
            onSubmit={handleConnect}
            className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="w-10 h-10 rounded-lg bg-[#F8EFD8] text-[#9A6A16] flex items-center justify-center mb-4">
                <Link2 className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-[#0B1D34]">
                Connect existing Spreadsheet
              </h2>
              <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                Already have a VTI Master Google Sheet? Paste its URL or Spreadsheet ID
                below. Missing module tabs will be created automatically without
                removing existing data.
              </p>

              <label className="block mt-5">
                <span className="text-xs font-semibold text-slate-700">
                  Google Spreadsheet URL or ID
                </span>
                <input
                  type="text"
                  value={existingId}
                  onChange={(e) => setExistingId(e.target.value)}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="mt-1.5 w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#112B4A] font-mono text-xs"
                />
              </label>

              <div className="mt-4 text-xs text-slate-500 leading-relaxed">
                Share the spreadsheet with authorized VTI team members in Google Drive
                so every signed-in user can read and update live data according to
                their MIS role.
              </div>
            </div>

            <button
              type="submit"
              disabled={busy !== null}
              className="mt-6 w-full py-2.5 px-4 rounded-lg bg-white hover:bg-slate-50 text-[#0B1D34] border border-[#0B1D34] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              {busy === 'connect' ? 'Connecting...' : 'Connect Spreadsheet'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
};
