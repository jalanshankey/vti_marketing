import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useMis } from '../context/MisContext';

export const ConfirmModal: React.FC = () => {
  const { confirmState, clearConfirm } = useMis();
  const [running, setRunning] = useState(false);

  if (!confirmState) return null;

  const handleConfirm = async () => {
    setRunning(true);
    try {
      await confirmState.onConfirm();
    } finally {
      setRunning(false);
      clearConfirm();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071426]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              confirmState.tone === 'danger'
                ? 'bg-red-50 text-red-700'
                : 'bg-[#F8EFD8] text-[#9A6A16]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#0B1D34]">{confirmState.title}</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              {confirmState.description}
            </p>
          </div>
        </div>
        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={running}
            onClick={clearConfirm}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => void handleConfirm()}
            className={`px-4 py-2 text-xs font-semibold rounded-lg text-white cursor-pointer disabled:opacity-60 ${
              confirmState.tone === 'danger'
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#0B1D34] hover:bg-[#112B4A]'
            }`}
          >
            {running ? 'Syncing...' : confirmState.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ConflictModal: React.FC = () => {
  const { conflict, resolveConflictKeepServer, resolveConflictOverwrite } = useMis();
  const [busy, setBusy] = useState(false);

  if (!conflict) return null;

  const changedKeys = Object.keys(conflict.attemptedChanges).filter(
    (k) =>
      !['version', 'updatedAt', 'updatedBy', 'createdAt', 'createdBy'].includes(k) &&
      String(conflict.serverRecord[k] ?? '') !== String(conflict.attemptedChanges[k] ?? '')
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#071426]/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0B1D34]">
              Edit Conflict Detected · {conflict.recordId}
            </h3>
            <p className="mt-1 text-xs text-slate-600">{conflict.message}</p>
          </div>
        </div>

        <div className="mt-5 border border-slate-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="text-left px-3 py-2 font-semibold">Field</th>
                <th className="text-left px-3 py-2 font-semibold">Current Google Sheet Value</th>
                <th className="text-left px-3 py-2 font-semibold">Your Attempted Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {changedKeys.length > 0 ? (
                changedKeys.map((k) => (
                  <tr key={k}>
                    <td className="px-3 py-2 font-mono text-slate-700">{k}</td>
                    <td className="px-3 py-2 text-slate-800 bg-slate-50/50">
                      {String(conflict.serverRecord[k] ?? '—')}
                    </td>
                    <td className="px-3 py-2 text-[#0B1D34] font-semibold bg-amber-50/40">
                      {String(conflict.attemptedChanges[k] ?? '—')}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={3} className="px-3 py-4 text-center text-slate-500">
                    Version changed remotely. Choose whether to reload or overwrite.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={resolveConflictKeepServer}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Keep Google Sheet Version
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await resolveConflictOverwrite();
              } finally {
                setBusy(false);
              }
            }}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B1D34] hover:bg-[#112B4A] text-white cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Saving...' : 'Overwrite with My Edit'}
          </button>
        </div>
      </div>
    </div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useMis();
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error'
              ? XCircle
              : t.tone === 'warning'
                ? AlertTriangle
                : Info;
        const color =
          t.tone === 'success'
            ? 'text-emerald-700'
            : t.tone === 'error'
              ? 'text-red-700'
              : t.tone === 'warning'
                ? 'text-amber-700'
                : 'text-[#112B4A]';
        return (
          <div
            key={t.id}
            className="pointer-events-auto bg-white border border-slate-200 rounded-lg px-4 py-3 shadow-lg flex items-center gap-3 text-xs text-slate-800"
          >
            <Icon className={`w-4 h-4 shrink-0 ${color}`} />
            <span className="flex-1 leading-snug">{t.title}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
