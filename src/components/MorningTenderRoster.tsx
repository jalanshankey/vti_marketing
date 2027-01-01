import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
} from 'lucide-react';
import { useMis } from '../context/MisContext';
import { formatCr } from '../shared/calculations';
import {
  WATER_DIVISION_TENDERS,
  buildDaysRemaining,
} from '../shared/waterDivisionTenders';

export interface RosterItem {
  tenderRef: string;
  organization: string;
  title: string;
  portal: string;
  location: string;
  valueLabel: string;
  closesLabel: string;
  closesDateIso: string;
  daysLeft: number;
  portalUrl: string | null;
  synced: boolean;
}

function buildCountdownText(days: number): { label: string; className: string } {
  if (days === 0) return { label: 'Closes today', className: 'text-red-700 font-bold' };
  if (days === 1) return { label: '1 day left', className: 'text-red-700 font-semibold' };
  if (days <= 3) return { label: `${days} days left`, className: 'text-amber-700 font-semibold' };
  return { label: `${days} days left`, className: 'text-slate-700 font-medium' };
}

export const MorningTenderRoster: React.FC<{
  compact?: boolean;
  showOpenHubButton?: boolean;
}> = ({ compact = false, showOpenHubButton = true }) => {
  const { db, setRoute, notify } = useMis();
  const [windowTab, setWindowTab] = useState<'3d' | '7d' | 'all7'>('all7');
  const [copied, setCopied] = useState(false);

  const { dueIn3, dueIn4To7, allDueIn7 } = useMemo(() => {
    const syncedRefs = new Set(
      db.Bid_Results.map((b) => (b.tenderRef || '').trim().toLowerCase()).filter(Boolean)
    );
    const seen = new Set<string>();
    const items: RosterItem[] = [];

    for (const t of WATER_DIVISION_TENDERS) {
      const days = buildDaysRemaining(t.closesDateIso);
      if (days < 0 || days > 7) continue;
      seen.add(t.tenderRef.trim().toLowerCase());
      items.push({
        tenderRef: t.tenderRef,
        organization: t.organization,
        title: t.title,
        portal: t.portal,
        location: t.city ? `${t.city}, ${t.state}` : t.state || '—',
        valueLabel: t.valueLabel,
        closesLabel: t.closesLabel,
        closesDateIso: t.closesDateIso,
        daysLeft: days,
        portalUrl: t.portalUrl,
        synced: syncedRefs.has(t.tenderRef.trim().toLowerCase()),
      });
    }

    for (const b of db.Bid_Results) {
      if (b.result !== 'Pending' || !b.bidDate) continue;
      const key = (b.tenderRef || '').trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      const iso = b.bidDate.slice(0, 10);
      const days = buildDaysRemaining(iso);
      if (days < 0 || days > 7) continue;
      items.push({
        tenderRef: b.tenderRef,
        organization: b.customer || 'Pending buyer',
        title: b.valveDescription || b.projectName || b.tenderRef,
        portal: 'Bid Register',
        location: '—',
        valueLabel: b.estimatedValueCr !== null ? formatCr(b.estimatedValueCr) : 'Not disclosed',
        closesLabel: iso,
        closesDateIso: iso,
        daysLeft: days,
        portalUrl: null,
        synced: true,
      });
    }

    items.sort((a, b) => a.daysLeft - b.daysLeft || a.tenderRef.localeCompare(b.tenderRef));
    const urgent = items.filter((i) => i.daysLeft <= 3);
    const week = items.filter((i) => i.daysLeft >= 4 && i.daysLeft <= 7);
    return { dueIn3: urgent, dueIn4To7: week, allDueIn7: items };
  }, [db.Bid_Results]);

  const displayed =
    windowTab === '3d' ? dueIn3 : windowTab === '7d' ? dueIn4To7 : allDueIn7;

  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handleCopyBriefing = async () => {
    const lines: string[] = [
      `VTI Morning Tender Roster — ${todayDisplay}`,
      `Closing within 3 days: ${dueIn3.length} | Closing in 4–7 days: ${dueIn4To7.length}`,
      '',
    ];
    if (dueIn3.length > 0) {
      lines.push('URGENT (Next 3 Days):');
      dueIn3.forEach((i) => {
        lines.push(
          `• [${i.daysLeft === 0 ? 'TODAY' : `${i.daysLeft}d`}] ${i.tenderRef} — ${i.organization} (${i.portal}, ${i.valueLabel}) · Closes ${i.closesLabel}`
        );
      });
      lines.push('');
    }
    if (dueIn4To7.length > 0) {
      lines.push('UPCOMING (4–7 Days):');
      dueIn4To7.forEach((i) => {
        lines.push(
          `• [${i.daysLeft}d] ${i.tenderRef} — ${i.organization} (${i.portal}, ${i.valueLabel}) · Closes ${i.closesLabel}`
        );
      });
    }
    if (allDueIn7.length === 0) {
      lines.push('No pending bids closing within the next 7 days.');
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      notify('Morning roster summary copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Could not copy automatically. Please check browser clipboard permissions.', 'error');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[var(--brand-accent-strong)] shrink-0" />
            <h3 className="text-sm font-bold text-[#0B1D34]">
              Morning Roster — Closing Bids (Next 3 &amp; 7 Days)
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {todayDisplay} · {dueIn3.length} urgent (0–3d) · {dueIn4To7.length} upcoming (4–7d)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyBriefing()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#0B1D34] cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-500" />
            )}
            {copied ? 'Copied' : 'Copy Summary'}
          </button>
          {showOpenHubButton && (
            <button
              type="button"
              onClick={() => setRoute('tenders')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold cursor-pointer"
            >
              Open Live Tenders
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Summary Split Strip */}
      <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/60">
        <button
          type="button"
          onClick={() => setWindowTab('3d')}
          className={`px-4 py-3 text-left transition-colors cursor-pointer ${
            windowTab === '3d' ? 'bg-[#FFFDF8]' : 'hover:bg-slate-100/70'
          }`}
        >
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-red-700">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Next 3 Days
          </div>
          <div className="font-display text-xl font-bold text-[#0B1D34] tabular-nums mt-0.5">
            {dueIn3.length}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setWindowTab('7d')}
          className={`px-4 py-3 text-left transition-colors cursor-pointer ${
            windowTab === '7d' ? 'bg-[#FFFDF8]' : 'hover:bg-slate-100/70'
          }`}
        >
          <div className="text-[11px] font-medium text-amber-700">4 to 7 Days</div>
          <div className="font-display text-xl font-bold text-[#0B1D34] tabular-nums mt-0.5">
            {dueIn4To7.length}
          </div>
        </button>
        <button
          type="button"
          onClick={() => setWindowTab('all7')}
          className={`px-4 py-3 text-left transition-colors cursor-pointer ${
            windowTab === 'all7' ? 'bg-[#FFFDF8]' : 'hover:bg-slate-100/70'
          }`}
        >
          <div className="text-[11px] font-medium text-slate-600">Total (≤ 7 Days)</div>
          <div className="font-display text-xl font-bold text-[#0B1D34] tabular-nums mt-0.5">
            {allDueIn7.length}
          </div>
        </button>
      </div>

      {/* Roster Table */}
      {displayed.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-500">
          No pending bids closing in this window. Check Live Tenders for upcoming dates beyond 7 days.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Countdown</th>
                <th className="px-4 py-2.5 font-semibold">Tender Ref / Portal</th>
                <th className="px-4 py-2.5 font-semibold">Buyer &amp; Scope</th>
                <th className="px-4 py-2.5 font-semibold text-right">Value</th>
                <th className="px-4 py-2.5 font-semibold">Closes</th>
                <th className="px-4 py-2.5 font-semibold text-right">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(compact ? displayed.slice(0, 12) : displayed).map((item) => {
                const cd = buildCountdownText(item.daysLeft);
                return (
                  <tr
                    key={`${item.tenderRef}-${item.closesDateIso}`}
                    className={
                      item.daysLeft <= 1
                        ? 'bg-red-50/35 hover:bg-red-50/60'
                        : item.daysLeft <= 3
                          ? 'bg-amber-50/25 hover:bg-amber-50/50'
                          : 'hover:bg-slate-50/80'
                    }
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className={cd.className}>{cd.label}</span>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#0B1D34]">
                        {item.tenderRef}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.portal}</div>
                    </td>
                    <td className="px-4 py-2.5 max-w-md">
                      <div className="font-semibold text-[#0B1D34] truncate">
                        {item.organization}
                      </div>
                      <div className="text-[11px] text-slate-600 line-clamp-1">
                        {item.title}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap font-mono tabular-nums text-[#0B1D34]">
                      {item.valueLabel}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-700">
                      {item.closesLabel}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {item.portalUrl ? (
                        <a
                          href={item.portalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-secondary)] hover:underline"
                        >
                          Portal
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setRoute('bids')}
                          className="text-[11px] font-semibold text-[var(--brand-secondary)] hover:underline cursor-pointer"
                        >
                          Open
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {compact && displayed.length > 12 && (
        <div className="px-5 py-2.5 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between text-[11px] text-slate-500">
          <span>Showing 12 of {displayed.length} closing bids.</span>
          <button
            type="button"
            onClick={() => setRoute('tenders')}
            className="font-semibold text-[#112B4A] hover:underline cursor-pointer"
          >
            View full roster →
          </button>
        </div>
      )}
    </div>
  );
};
