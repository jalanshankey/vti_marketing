import React, { useState } from 'react';
import {
  Award,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Factory,
  FileText,
  Globe,
  Mail,
  MapPin,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useMis } from '../../context/MisContext';
import {
  VTI_APPROVALS,
  VTI_ASSETS,
  VTI_CERTIFICATIONS,
  VTI_KEY_CLIENTS,
  VTI_OFFICES,
  VTI_OVERVIEW,
  VTI_PRODUCTS,
  VTI_REGIONAL_OFFICES,
} from '../../shared/vtiCompanyProfile';
import type { IntroMailPrefill } from '../IntroMailComposer';

export const CompanyProfileView: React.FC<{
  onOpenIntroMail?: (prefill: IntroMailPrefill) => void;
}> = ({ onOpenIntroMail }) => {
  const { notify, setRoute } = useMis();
  const [previewDoc, setPreviewDoc] = useState<'profile' | 'catalogue' | null>(null);
  const [copiedKey, setCopiedKey] = useState<'profile' | 'catalogue' | null>(null);

  const handleCopyAssetLink = async (key: 'profile' | 'catalogue', path: string) => {
    const url = `${window.location.origin}${path}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedKey(key);
      notify('PDF link copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      notify('Could not copy link automatically.', 'warning');
    }
  };

  const triggerIntroMail = (templateId: IntroMailPrefill['templateId'] = 'vendor_india') => {
    if (onOpenIntroMail) {
      onOpenIntroMail({ templateId });
    } else {
      setRoute('intro_mail');
    }
  };

  const activePreviewUrl =
    previewDoc === 'profile'
      ? VTI_ASSETS.companyProfilePdf
      : previewDoc === 'catalogue'
        ? VTI_ASSETS.cataloguePdf
        : null;

  return (
    <div className="space-y-6">
      {/* Executive Header */}
      <div className="bg-[var(--brand-primary)] text-white rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-3xl space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--brand-accent)]">
            {VTI_OVERVIEW.indiaEntity} · {VTI_OVERVIEW.uaeEntity}
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
            {VTI_OVERVIEW.groupName} — Company Profile &amp; Sales Kit
          </h1>
          <p className="text-sm text-slate-200 leading-relaxed">
            {VTI_OVERVIEW.headline}
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
              <a
                href={VTI_ASSETS.website}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white underline underline-offset-2"
              >
                {VTI_ASSETS.websiteDisplay}
              </a>
            </span>
            <span>Founded {VTI_OVERVIEW.founded}</span>
            <span>UAE Hub: {VTI_OVERVIEW.uaeFounded}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => triggerIntroMail('vendor_india')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--brand-accent)] hover:bg-[#e3b354] text-[#071426] text-xs font-bold cursor-pointer transition-colors"
          >
            <Mail className="w-4 h-4" />
            Send Introduction Mail
          </button>
          <button
            type="button"
            onClick={() => triggerIntroMail('international_uae')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/25 hover:bg-white/10 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            Dubai / Export Intro
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <FactTile label="Total Team Strength" value={`${VTI_OVERVIEW.employees}`} sub="Quality 30 · Prod. 54 · Design 10 · Sales 12" />
        <FactTile label="Manufacturing Heritage" value="2008" sub="Taloja MIDC operations since 2012" />
        <FactTile label="Expansion Site" value="127 Acres" sub="Kachchh, Gujarat (513,951 sq mtr)" />
        <FactTile label="Max Valve Size" value="4,600 mm" sub="Butterfly & custom fabricated valves" />
      </div>

      {/* Official PDFs / Collateral Hub */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
          Official Documents &amp; Product Catalogue
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <PdfCard
            title="VTI Group Company Profile"
            meta="24 pages · PDF · Overview, approvals, factory area, clients & offices"
            url={VTI_ASSETS.companyProfilePdf}
            previewing={previewDoc === 'profile'}
            copied={copiedKey === 'profile'}
            onTogglePreview={() => setPreviewDoc((cur) => (cur === 'profile' ? null : 'profile'))}
            onCopyLink={() => void handleCopyAssetLink('profile', VTI_ASSETS.companyProfilePdf)}
          />
          <PdfCard
            title="Valve Tech Industries Product Catalogue"
            meta="66 pages · PDF · Gate, Globe, Check, Ball, Butterfly, Plug & test charts"
            url={VTI_ASSETS.cataloguePdf}
            previewing={previewDoc === 'catalogue'}
            copied={copiedKey === 'catalogue'}
            onTogglePreview={() => setPreviewDoc((cur) => (cur === 'catalogue' ? null : 'catalogue'))}
            onCopyLink={() => void handleCopyAssetLink('catalogue', VTI_ASSETS.cataloguePdf)}
          />
        </div>

        {activePreviewUrl && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
              <div className="text-xs font-semibold text-[var(--brand-primary)]">
                {previewDoc === 'profile'
                  ? VTI_ASSETS.companyProfileLabel
                  : VTI_ASSETS.catalogueLabel}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={activePreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--brand-secondary)] hover:underline"
                >
                  Open full screen
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Close PDF preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={activePreviewUrl}
              title={previewDoc === 'profile' ? 'VTI Company Profile PDF' : 'VTI Product Catalogue PDF'}
              className="w-full h-[640px] bg-slate-100"
            />
          </div>
        )}
      </section>

      {/* About & Key Strengths */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Building2 className="w-4 h-4 text-[var(--brand-accent-strong)]" />
            About VTI Group
          </div>
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
            {VTI_OVERVIEW.summary}
          </p>
          <p className="text-xs font-medium text-[var(--brand-primary)] pt-2 border-t border-slate-100 italic">
            &ldquo;{VTI_OVERVIEW.promise}&rdquo;
          </p>
        </div>

        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {VTI_OVERVIEW.keyStrengths.map((s) => (
            <div key={s.title} className="bg-white border border-slate-200 rounded-xl p-4">
              <h3 className="text-xs font-bold text-[var(--brand-primary)]">{s.title}</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{s.description}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Product & Manufacturing Range Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[var(--brand-primary)]">
              Product &amp; Manufacturing Range
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Industrial valves, pipes, fittings, flanges, and pressure vessels — critical Hydrogen &amp; Oxygen services available.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">{VTI_PRODUCTS.length} product lines</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="px-5 py-3">Product</th>
                <th className="px-5 py-3">Size Range</th>
                <th className="px-5 py-3">Pressure Class</th>
                <th className="px-5 py-3">Key Specs / Options</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {VTI_PRODUCTS.map((item) => (
                <tr key={item.product} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-[var(--brand-primary)]">{item.product}</td>
                  <td className="px-5 py-3 font-mono text-slate-700 tabular-nums">{item.sizeRangeMm}</td>
                  <td className="px-5 py-3 text-slate-700">{item.pressureClass}</td>
                  <td className="px-5 py-3 text-slate-500">{item.notes || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Certifications & Major Approvals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            Certifications &amp; Standards
          </div>
          <ul className="divide-y divide-slate-100 text-xs text-slate-700">
            {VTI_CERTIFICATIONS.map((cert) => (
              <li key={cert} className="py-2.5 flex items-center gap-2.5">
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>{cert}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Award className="w-4 h-4 text-[var(--brand-accent-strong)]" />
            Major Vendor Approvals ({VTI_APPROVALS.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs text-slate-700 pt-1">
            {VTI_APPROVALS.map((approval) => (
              <div key={approval} className="py-1.5 border-b border-slate-100 flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--brand-secondary)] shrink-0" />
                <span>{approval}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Leadership & Team Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Users className="w-4 h-4 text-[var(--brand-secondary)]" />
            Leadership &amp; Key Contacts
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {VTI_OVERVIEW.leadership.map((person) => (
              <div key={person.name} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50">
                <div className="text-xs font-bold text-[var(--brand-primary)]">{person.name}</div>
                <div className="text-[11px] font-medium text-[var(--brand-accent-strong)] mt-0.5">
                  {person.title}
                </div>
                <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">{person.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Team Breakdown ({VTI_OVERVIEW.employees} Total)
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {VTI_OVERVIEW.teamBreakdown.map((dept) => (
              <div key={dept.role} className="py-2.5 flex items-center justify-between">
                <span className="text-slate-600">{dept.role}</span>
                <span className="font-mono font-bold text-[var(--brand-primary)] tabular-nums">
                  {dept.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Factory Area & Welding Capabilities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
            <Factory className="w-4 h-4 text-[var(--brand-secondary)]" />
            Factory Area &amp; Expansion Sites
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {VTI_OVERVIEW.factoryAreas.map((site) => (
              <div key={site.label} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-[var(--brand-primary)]">{site.label}</span>
                  <span className="text-slate-400"> · {site.location}</span>
                </div>
                <span className="font-mono text-slate-700 tabular-nums">{site.area}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            In-House Welding &amp; Overlay
          </div>
          <ul className="divide-y divide-slate-100 text-xs text-slate-700">
            {VTI_OVERVIEW.weldingCapabilities.map((cap) => (
              <li key={cap} className="py-2.5">
                {cap}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Esteemed Clients */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Esteemed Clients &amp; End Users
          </h2>
          <span className="text-[11px] font-mono text-slate-400">{VTI_KEY_CLIENTS.length} organizations</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-2 text-xs text-slate-700">
          {VTI_KEY_CLIENTS.map((client) => (
            <div key={client} className="py-1.5 border-b border-slate-100 font-medium">
              {client}
            </div>
          ))}
        </div>
      </section>

      {/* Offices & Regional Presence */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Offices &amp; Global Contact Details
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {VTI_OFFICES.map((office) => (
            <div key={office.title} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--brand-primary)]">
                <MapPin className="w-3.5 h-3.5 text-[var(--brand-accent-strong)] shrink-0" />
                {office.title}
              </div>
              <div className="text-[11px] font-semibold text-slate-600">{office.entity}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{office.address}</p>
              <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
                <div>Phone: {office.phone}</div>
                <div>
                  Email:{' '}
                  <a href={`mailto:${office.email}`} className="text-[var(--brand-secondary)] hover:underline">
                    {office.email}
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-3.5 text-xs text-slate-600 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-[var(--brand-primary)]">India Regional Offices:</span>
          <span>{VTI_REGIONAL_OFFICES.join(' · ')}</span>
        </div>
      </section>
    </div>
  );
};

const FactTile: React.FC<{ label: string; value: string; sub: string }> = ({ label, value, sub }) => (
  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5">
    <div className="text-[11px] font-medium text-slate-500">{label}</div>
    <div className="text-xl font-bold text-[var(--brand-primary)] tabular-nums mt-0.5">{value}</div>
    <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>
  </div>
);

const PdfCard: React.FC<{
  title: string;
  meta: string;
  url: string;
  previewing: boolean;
  copied: boolean;
  onTogglePreview: () => void;
  onCopyLink: () => void;
}> = ({ title, meta, url, previewing, copied, onTogglePreview, onCopyLink }) => (
  <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
    <div className="flex items-start gap-3">
      <div className="w-10 h-10 rounded-lg bg-slate-100 text-[var(--brand-primary)] flex items-center justify-center shrink-0">
        <FileText className="w-5 h-5" />
      </div>
      <div>
        <h3 className="text-sm font-bold text-[var(--brand-primary)]">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{meta}</p>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onTogglePreview}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
          previewing
            ? 'bg-[var(--brand-primary)] text-white'
            : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
        }`}
      >
        {previewing ? 'Hide Preview' : 'Preview Here'}
      </button>
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
      >
        <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
        Open PDF
      </a>
      <a
        href={url}
        download
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
      >
        <Download className="w-3.5 h-3.5 text-slate-500" />
        Download
      </a>
      <button
        type="button"
        onClick={onCopyLink}
        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
        {copied ? 'Copied' : 'Copy Link'}
      </button>
    </div>
  </div>
);
