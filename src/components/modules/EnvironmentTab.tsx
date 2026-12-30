import React, { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Lock, RefreshCw, Server, ShieldAlert } from 'lucide-react';
import firebaseConfig from '../../../firebase-applet-config.json';
import { useMis } from '../../context/MisContext';
import { api, type EnvStatusResponse, type EnvVariableInfo } from '../../lib/api';
import { ACTIVE_AUTH_DOMAIN } from '../../lib/auth';
import { formatDateTime } from '../../shared/calculations';

const STATUS_STYLE: Record<EnvVariableInfo['status'], string> = {
  Set: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Config: 'bg-sky-50 text-sky-800 border-sky-200',
  Default: 'bg-slate-100 text-slate-700 border-slate-200',
  Unset: 'bg-slate-50 text-slate-500 border-slate-200',
  Missing: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const EnvironmentTab: React.FC = () => {
  const { permissions, notify } = useMis();
  const [data, setData] = useState<EnvStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadEnv = useCallback(async () => {
    if (!permissions.canEditConfig) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.getEnvStatus();
      setData(res);
    } catch (err) {
      setError((err as Error).message || 'Could not load environment variables.');
    } finally {
      setLoading(false);
    }
  }, [permissions.canEditConfig]);

  useEffect(() => {
    void loadEnv();
  }, [loadEnv]);

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      notify(`Copied ${label} to clipboard`, 'success');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      notify('Could not copy automatically. Please copy manually.', 'warning');
    }
  };

  const handleCopyVercelTemplate = () => {
    if (!data) return;
    const lines = data.variables
      .filter((v) => v.requiredOnVercel && !v.secret)
      .map((v) => `${v.key}=${v.value || ''}`);
    void copyText('Vercel env template', lines.join('\n'));
  };

  if (!permissions.canEditConfig) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex items-center gap-3 text-xs text-amber-900">
        <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
        <span>Only Administrators can view environment variables and runtime settings.</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Runtime Summary */}
      <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-[var(--brand-primary)] flex items-center gap-2">
            <Server className="w-4 h-4 text-[var(--brand-accent-strong)]" />
            Environment Variables &amp; Runtime Status
          </h3>
          <p className="text-xs text-slate-500">
            Allowlisted configuration read live from the server. Private secrets stay masked and are
            never sent to the browser.
          </p>
          {data && (
            <div className="text-[11px] text-slate-500 font-mono pt-1">
              Runtime: <strong className="text-slate-800">{data.runtime}</strong> · Checked{' '}
              {formatDateTime(data.checkedAt)}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!data || loading}
            onClick={handleCopyVercelTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            {copiedKey === 'Vercel env template' ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            Copy Vercel Env Template
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadEnv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Server Environment Table */}
      <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <span className="text-xs font-bold text-[var(--brand-primary)]">
            Server Environment Variables
          </span>
          <span className="text-[11px] text-slate-500">
            {data ? `${data.variables.length} tracked variables` : 'Loading...'}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[760px]">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
              <tr>
                <th className="text-left px-4 py-2.5">Variable</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-left px-4 py-2.5">Value</th>
                <th className="text-left px-4 py-2.5">Source</th>
                <th className="text-left px-4 py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    Reading server environment status...
                  </td>
                </tr>
              ) : (
                (data?.variables || []).map((v) => (
                  <tr key={v.key} className="hover:bg-slate-50/70 align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[var(--brand-primary)] flex items-center gap-1.5">
                        {v.secret && <Lock className="w-3 h-3 text-slate-400" />}
                        {v.key}
                      </div>
                      {v.requiredOnVercel && (
                        <div className="text-[10px] text-amber-700 font-medium mt-0.5">
                          Required on Vercel
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded border text-[10px] font-semibold ${STATUS_STYLE[v.status]}`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-[280px]">
                      {v.value ? (
                        <div className="flex items-start gap-2">
                          <span className="font-mono text-[11px] text-slate-800 break-all">
                            {v.value}
                          </span>
                          {!v.secret && (
                            <button
                              type="button"
                              onClick={() => void copyText(v.key, v.value)}
                              className="p-1 text-slate-400 hover:text-[var(--brand-primary)] shrink-0 cursor-pointer"
                              title={`Copy ${v.key}`}
                              aria-label={`Copy ${v.key}`}
                            >
                              {copiedKey === v.key ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-slate-600 text-[11px]">
                      {v.source}
                    </td>
                    <td className="px-4 py-3 text-slate-600 leading-relaxed">{v.description}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Firebase Public Client Config Summary */}
      <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl p-5 space-y-3">
        <div>
          <h4 className="text-xs font-bold text-[var(--brand-primary)]">
            Client Firebase Auth Configuration
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Public identifiers bundled for Google Sign-In. Authorize your Vercel domain under this
            Firebase project&apos;s Authorized domains list.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {[
            { label: 'Project ID', value: firebaseConfig.projectId },
            { label: 'Active Auth Domain', value: ACTIVE_AUTH_DOMAIN },
            {
              label: 'VITE_USE_SAME_ORIGIN_AUTH_PROXY',
              value:
                String(import.meta.env.VITE_USE_SAME_ORIGIN_AUTH_PROXY || '').toLowerCase() ===
                'true'
                  ? 'true (custom proxy enabled)'
                  : 'false (default firebaseapp.com)',
            },
            {
              label: 'VITE_FIREBASE_AUTH_DOMAIN',
              value: String(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '').trim() || 'Unset',
            },
            { label: 'Storage Bucket', value: firebaseConfig.storageBucket },
            { label: 'Web API Key', value: firebaseConfig.apiKey ? 'Configured (bundled)' : 'Not set' },
          ].map((item) => (
            <div
              key={item.label}
              className="border border-slate-200 rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  {item.label}
                </div>
                <div className="font-mono text-[11px] text-[var(--brand-primary)] truncate mt-0.5">
                  {item.value}
                </div>
              </div>
              {item.label !== 'Web API Key' && item.value && (
                <button
                  type="button"
                  onClick={() => void copyText(item.label, item.value)}
                  className="p-1.5 text-slate-400 hover:text-[var(--brand-primary)] shrink-0 cursor-pointer"
                  aria-label={`Copy ${item.label}`}
                >
                  {copiedKey === item.label ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
