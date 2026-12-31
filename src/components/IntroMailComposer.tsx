import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Mail,
  NotebookPen,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { useMis } from '../context/MisContext';
import {
  VTI_ASSETS,
  VTI_EMAIL_TEMPLATES,
  VTI_SENDERS,
  buildGmailComposeUrl,
  buildMailtoUrl,
  type VtiEmailTemplate,
  type VtiSenderProfile,
} from '../shared/vtiCompanyProfile';

export interface IntroMailPrefill {
  to?: string;
  recipientName?: string;
  companyName?: string;
  entityType?: string;
  templateId?: VtiEmailTemplate['id'];
  customNote?: string;
}

interface CrmContactOption {
  key: string;
  entityType: 'Dealer' | 'Prospect' | 'Strategic Account' | 'Project';
  companyName: string;
  recipientName: string;
  email: string;
  subtitle: string;
  suggestedTemplate: VtiEmailTemplate['id'];
}

const CC_PRESETS = [
  { email: 'shankey@vtivalves.com', label: 'S. Jalan' },
  { email: 'sneha@vtivalves.com', label: 'Sneha Zade' },
  { email: 'contact@vtivalves.com', label: 'VTI General' },
];

function getAbsoluteAssetUrl(relativePath: string): string {
  if (typeof window === 'undefined') return `https://vti-marketing.vercel.app${relativePath}`;
  return `${window.location.origin}${relativePath}`;
}

function toggleCcEmail(current: string, email: string): string {
  const list = current
    .split(/[,;\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lower = email.toLowerCase();
  const exists = list.some((item) => item.toLowerCase() === lower);
  const next = exists ? list.filter((item) => item.toLowerCase() !== lower) : [...list, email];
  return next.join(', ');
}

function isEmailInList(current: string, email: string): boolean {
  return current
    .split(/[,;\s]+/)
    .map((s) => s.trim().toLowerCase())
    .includes(email.toLowerCase());
}

export const IntroMailComposer: React.FC<{
  prefill?: IntroMailPrefill | null;
  compact?: boolean;
  onLogged?: () => void;
}> = ({ prefill, compact = false, onLogged }) => {
  const { db, permissions, userProfile, createRecord, notify } = useMis();

  const initialTemplateId: VtiEmailTemplate['id'] = prefill?.templateId || 'vendor_india';
  const initialTemplate =
    VTI_EMAIL_TEMPLATES.find((t) => t.id === initialTemplateId) || VTI_EMAIL_TEMPLATES[0];

  const [templateId, setTemplateId] = useState<VtiEmailTemplate['id']>(initialTemplateId);
  const [senderId, setSenderId] = useState<VtiSenderProfile['id']>(initialTemplate.defaultSender);
  const [toEmail, setToEmail] = useState(prefill?.to || '');
  const [ccEmail, setCcEmail] = useState('');
  const [recipientName, setRecipientName] = useState(prefill?.recipientName || 'Sir/Madam');
  const [companyName, setCompanyName] = useState(prefill?.companyName || '');
  const [entityType, setEntityType] = useState(prefill?.entityType || 'Vendor / Client');
  const [customNote, setCustomNote] = useState(prefill?.customNote || '');
  const [includeProfilePdf, setIncludeProfilePdf] = useState(true);
  const [includeCataloguePdf, setIncludeCataloguePdf] = useState(true);
  const [autoLog, setAutoLog] = useState(permissions.canCreate);
  const [manualEdited, setManualEdited] = useState(false);

  const [pickerFilter, setPickerFilter] = useState<'All' | CrmContactOption['entityType']>('All');
  const [selectedCrmKey, setSelectedCrmKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [logging, setLogging] = useState(false);

  const profileUrl = useMemo(() => getAbsoluteAssetUrl(VTI_ASSETS.companyProfilePdf), []);
  const catalogueUrl = useMemo(() => getAbsoluteAssetUrl(VTI_ASSETS.cataloguePdf), []);

  const activeTemplate = useMemo(
    () => VTI_EMAIL_TEMPLATES.find((t) => t.id === templateId) || VTI_EMAIL_TEMPLATES[0],
    [templateId]
  );

  const activeSender = useMemo(
    () => VTI_SENDERS.find((s) => s.id === senderId) || VTI_SENDERS[0],
    [senderId]
  );

  const generatedSubject = useMemo(() => {
    if (companyName.trim()) {
      return `${activeTemplate.defaultSubject} – ${companyName.trim()}`;
    }
    return activeTemplate.defaultSubject;
  }, [activeTemplate, companyName]);

  const generatedBody = useMemo(
    () =>
      activeTemplate.buildBody({
        recipientName: recipientName.trim() || 'Sir/Madam',
        companyName: companyName.trim(),
        customNote,
        includeProfilePdf,
        includeCataloguePdf,
        profileUrl,
        catalogueUrl,
        sender: activeSender,
      }),
    [
      activeTemplate,
      activeSender,
      catalogueUrl,
      companyName,
      customNote,
      includeCataloguePdf,
      includeProfilePdf,
      profileUrl,
      recipientName,
    ]
  );

  const [subject, setSubject] = useState(generatedSubject);
  const [body, setBody] = useState(generatedBody);

  // Sync generated content unless user has manually edited subject/body
  useEffect(() => {
    if (!manualEdited) {
      setSubject(generatedSubject);
      setBody(generatedBody);
    }
  }, [generatedBody, generatedSubject, manualEdited]);

  // Apply updated prefill when opened for a different record
  useEffect(() => {
    if (!prefill) return;
    const nextTplId = prefill.templateId || 'vendor_india';
    const nextTpl = VTI_EMAIL_TEMPLATES.find((t) => t.id === nextTplId) || VTI_EMAIL_TEMPLATES[0];
    setTemplateId(nextTplId);
    setSenderId(nextTpl.defaultSender);
    setToEmail(prefill.to || '');
    setRecipientName(prefill.recipientName || 'Sir/Madam');
    setCompanyName(prefill.companyName || '');
    setEntityType(prefill.entityType || 'Vendor / Client');
    setCustomNote(prefill.customNote || '');
    setManualEdited(false);
    setSelectedCrmKey('');
  }, [prefill]);

  const crmOptions = useMemo<CrmContactOption[]>(() => {
    const list: CrmContactOption[] = [];
    db.Dealers.forEach((d) => {
      list.push({
        key: `Dealer:${d.id}`,
        entityType: 'Dealer',
        companyName: d.companyName,
        recipientName: d.contactPerson || 'Sir/Madam',
        email: d.email || '',
        subtitle: [d.city, d.state].filter(Boolean).join(', ') || d.territory,
        suggestedTemplate: 'dealership_invite',
      });
    });
    db.Prospects.forEach((p) => {
      list.push({
        key: `Prospect:${p.id}`,
        entityType: 'Prospect',
        companyName: p.companyName,
        recipientName: p.contactPerson || 'Sir/Madam',
        email: p.email || '',
        subtitle: [p.city, p.state, p.status].filter(Boolean).join(' · '),
        suggestedTemplate: 'dealership_invite',
      });
    });
    db.Strategic_Accounts.forEach((a) => {
      list.push({
        key: `Account:${a.id}`,
        entityType: 'Strategic Account',
        companyName: a.companyName,
        recipientName: a.keyContacts || 'Sir/Madam',
        email: a.email || '',
        subtitle: [a.accountType, a.sector].filter(Boolean).join(' · '),
        suggestedTemplate: 'vendor_india',
      });
    });
    db.Projects.forEach((pr) => {
      list.push({
        key: `Project:${pr.id}`,
        entityType: 'Project',
        companyName: pr.customer || pr.projectName,
        recipientName: 'Procurement / Projects Team',
        email: '',
        subtitle: [pr.projectName, pr.state].filter(Boolean).join(' · '),
        suggestedTemplate: 'project_followup',
      });
    });
    return list;
  }, [db.Dealers, db.Projects, db.Prospects, db.Strategic_Accounts]);

  const filteredCrmOptions = useMemo(
    () =>
      pickerFilter === 'All'
        ? crmOptions
        : crmOptions.filter((o) => o.entityType === pickerFilter),
    [crmOptions, pickerFilter]
  );

  const handleSelectCrm = (key: string) => {
    setSelectedCrmKey(key);
    const item = crmOptions.find((o) => o.key === key);
    if (!item) return;
    setCompanyName(item.companyName);
    setRecipientName(item.recipientName);
    setToEmail(item.email);
    setEntityType(item.entityType);
    setTemplateId(item.suggestedTemplate);
    const nextTpl =
      VTI_EMAIL_TEMPLATES.find((t) => t.id === item.suggestedTemplate) || VTI_EMAIL_TEMPLATES[0];
    setSenderId(nextTpl.defaultSender);
    setManualEdited(false);
  };

  const handleTemplateChange = (nextId: VtiEmailTemplate['id']) => {
    setTemplateId(nextId);
    const tpl = VTI_EMAIL_TEMPLATES.find((t) => t.id === nextId);
    if (tpl) setSenderId(tpl.defaultSender);
    setManualEdited(false);
  };

  const gmailUrl = useMemo(
    () =>
      buildGmailComposeUrl({
        to: toEmail.trim(),
        cc: ccEmail.trim() || undefined,
        subject,
        body,
      }),
    [body, ccEmail, subject, toEmail]
  );

  const mailtoUrl = useMemo(
    () =>
      buildMailtoUrl({
        to: toEmail.trim(),
        cc: ccEmail.trim() || undefined,
        subject,
        body,
      }),
    [body, ccEmail, subject, toEmail]
  );

  const handleCopyEmail = async () => {
    const fullText = `Subject: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      notify('Introduction email copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('Could not copy automatically. Select the text and copy manually.', 'warning');
    }
  };

  const logEmailActivity = async (channel: string) => {
    if (!permissions.canCreate || logging) return;
    setLogging(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const attachments = [
        includeProfilePdf ? 'Company Profile PDF' : null,
        includeCataloguePdf ? 'Product Catalogue PDF' : null,
      ]
        .filter(Boolean)
        .join(', ');

      await createRecord(
        'Activities',
        {
          description: `Sent intro email (${activeTemplate.name}) via ${channel}`,
          linkedEntityType: entityType || 'Vendor / Client',
          linkedEntityName: companyName.trim() || toEmail.trim() || 'Direct Outreach',
          assignedEmployee: userProfile.displayName || activeSender.name,
          priority: 'Medium',
          dueDate: today,
          status: 'Completed',
          completionDate: today,
          remarks: `To: ${toEmail.trim() || '—'}${ccEmail.trim() ? ` | CC: ${ccEmail.trim()}` : ''} | Subject: ${subject}${attachments ? ` | Links: ${attachments}` : ''}`,
        },
        true
      );
      onLogged?.();
    } finally {
      setLogging(false);
    }
  };

  const handleChannelClick = (channel: string) => {
    if (autoLog && permissions.canCreate) {
      void logEmailActivity(channel);
    }
  };

  return (
    <div className={`grid grid-cols-1 ${compact ? 'xl:grid-cols-12' : 'lg:grid-cols-12'} gap-5`}>
      {/* Left Configuration Column */}
      <div className={`${compact ? 'xl:col-span-5' : 'lg:col-span-5'} space-y-4`}>
        {/* CRM Recipient Picker */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Pick from CRM Records
            </h3>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {filteredCrmOptions.length} records
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(['All', 'Prospect', 'Dealer', 'Strategic Account', 'Project'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPickerFilter(t)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  pickerFilter === t
                    ? 'bg-[var(--brand-primary)] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <select
            value={selectedCrmKey}
            onChange={(e) => handleSelectCrm(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
          >
            <option value="">Choose a dealer, prospect, account, or project...</option>
            {filteredCrmOptions.map((item) => (
              <option key={item.key} value={item.key}>
                [{item.entityType}] {item.companyName}
                {item.subtitle ? ` — ${item.subtitle}` : ''}
                {item.email ? ` (${item.email})` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Template Selection */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Introduction Template
          </h3>
          <div className="space-y-2">
            {VTI_EMAIL_TEMPLATES.map((tpl) => {
              const active = tpl.id === templateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleTemplateChange(tpl.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--brand-primary)] bg-slate-50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--brand-primary)]">
                      {tpl.name}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-[var(--brand-accent-strong)] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {tpl.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sender Signature & Official PDF Links */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Sender Signature
            </span>
            <select
              value={senderId}
              onChange={(e) => {
                setSenderId(e.target.value as VtiSenderProfile['id']);
                setManualEdited(false);
              }}
              className="mt-1.5 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            >
              {VTI_SENDERS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.title} ({s.email})
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Official PDF Links in Email Body
            </div>

            <div className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <label className="flex items-start gap-2 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={includeProfilePdf}
                  onChange={(e) => {
                    setIncludeProfilePdf(e.target.checked);
                    setManualEdited(false);
                  }}
                  className="mt-0.5 accent-[var(--brand-primary)]"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800">Company Profile (24 pp.)</div>
                  <div className="text-[11px] text-slate-500">VTI Group overview, approvals & plants</div>
                </div>
              </label>
              <a
                href={VTI_ASSETS.companyProfilePdf}
                download
                className="p-1.5 text-slate-500 hover:text-[var(--brand-primary)] shrink-0"
                title="Download PDF to attach manually"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
              <label className="flex items-start gap-2 cursor-pointer min-w-0">
                <input
                  type="checkbox"
                  checked={includeCataloguePdf}
                  onChange={(e) => {
                    setIncludeCataloguePdf(e.target.checked);
                    setManualEdited(false);
                  }}
                  className="mt-0.5 accent-[var(--brand-primary)]"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-800">Product Catalogue (66 pp.)</div>
                  <div className="text-[11px] text-slate-500">Dimensions, MOC & test pressure charts</div>
                </div>
              </label>
              <a
                href={VTI_ASSETS.cataloguePdf}
                download
                className="p-1.5 text-slate-500 hover:text-[var(--brand-primary)] shrink-0"
                title="Download PDF to attach manually"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Right Composer Column */}
      <div className={`${compact ? 'xl:col-span-7' : 'lg:col-span-7'} bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">To Email</span>
            <input
              type="email"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              placeholder="procurement@company.com"
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Recipient Name</span>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => {
                setRecipientName(e.target.value);
                setManualEdited(false);
              }}
              placeholder="Sir/Madam or Contact Person"
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">Organization / Company</span>
            <input
              type="text"
              value={companyName}
              onChange={(e) => {
                setCompanyName(e.target.value);
                setManualEdited(false);
              }}
              placeholder="e.g. Larsen & Toubro / IOCL"
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-700">CC</span>
            <input
              type="text"
              value={ccEmail}
              onChange={(e) => setCcEmail(e.target.value)}
              placeholder="Optional CC emails"
              className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
          </label>
        </div>

        {/* Quick CC Presets */}
        <div className="flex flex-wrap items-center gap-2 -mt-1">
          <span className="text-[11px] font-medium text-slate-500">Quick CC:</span>
          {CC_PRESETS.map((preset) => {
            const selected = isEmailInList(ccEmail, preset.email);
            return (
              <button
                key={preset.email}
                type="button"
                onClick={() => setCcEmail((prev) => toggleCcEmail(prev, preset.email))}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                  selected
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {selected ? '✓ ' : '+ '}
                {preset.label}
              </button>
            );
          })}
        </div>

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">
            Custom Project / Enquiry Note (optional)
          </span>
          <input
            type="text"
            value={customNote}
            onChange={(e) => {
              setCustomNote(e.target.value);
              setManualEdited(false);
            }}
            placeholder="e.g. Regarding Butterfly & Gate Valves package for your upcoming expansion..."
            className="mt-1 w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
          />
        </label>

        <div className="pt-2 border-t border-slate-100 space-y-3 flex-1 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">Subject</span>
            {manualEdited && (
              <button
                type="button"
                onClick={() => setManualEdited(false)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand-secondary)] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset to template
              </button>
            )}
          </div>
          <input
            type="text"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setManualEdited(true);
            }}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
          />

          <label className="flex-1 flex flex-col">
            <span className="text-xs font-semibold text-slate-700 mb-1">Email Body</span>
            <textarea
              rows={compact ? 12 : 16}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setManualEdited(true);
              }}
              className="w-full flex-1 px-3.5 py-3 text-xs leading-relaxed font-sans border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-secondary)]"
            />
          </label>
        </div>

        {/* Auto-log toggle & Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          {permissions.canCreate ? (
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={autoLog}
                onChange={(e) => setAutoLog(e.target.checked)}
                className="accent-[var(--brand-primary)]"
              />
              Auto-log in Activity Tracker when sending
            </label>
          ) : (
            <span className="text-[11px] text-slate-500">
              Read-only role: email logging disabled.
            </span>
          )}
          <span className="text-[11px] text-slate-400 tabular-nums">
            {body.length.toLocaleString()} chars · {includeProfilePdf || includeCataloguePdf ? 'PDF links included' : 'No PDF links'}
          </span>
        </div>

        {/* Send Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={gmailUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleChannelClick('Gmail')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--brand-primary)] hover:bg-[var(--brand-secondary)] text-white text-xs font-semibold transition-colors"
          >
            <Send className="w-3.5 h-3.5 text-[var(--brand-accent)]" />
            Send via Gmail
            <ExternalLink className="w-3 h-3 opacity-75" />
          </a>

          <a
            href={mailtoUrl}
            onClick={() => handleChannelClick('Mail App')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition-colors"
          >
            <Mail className="w-3.5 h-3.5 text-slate-500" />
            Open Mail App
          </a>

          <button
            type="button"
            onClick={() => void handleCopyEmail()}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-slate-500" />}
            {copied ? 'Copied' : 'Copy Email'}
          </button>

          {permissions.canCreate && (
            <button
              type="button"
              disabled={logging}
              onClick={() => void logEmailActivity('Direct Log')}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <NotebookPen className="w-3.5 h-3.5 text-[var(--brand-accent-strong)]" />
              {logging ? 'Logging...' : 'Log Only'}
            </button>
          )}
        </div>

        <div className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2.5 text-[11px] text-slate-600 leading-relaxed">
          <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
          <span>
            Gmail and your mail app open with the full email and live PDF links ready to send—no extra Google OAuth permissions required. To attach PDF files directly, use the download buttons on the left and drop them into your draft.
          </span>
        </div>
      </div>
    </div>
  );
};

export const IntroMailModal: React.FC<{
  open: boolean;
  prefill: IntroMailPrefill | null;
  onClose: () => void;
}> = ({ open, prefill, onClose }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#071426]/60 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-[var(--brand-canvas)] border border-slate-200 rounded-xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[var(--brand-primary)] truncate">
              Send VTI Group Introduction Email
              {prefill?.companyName ? ` — ${prefill.companyName}` : ''}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose a template, verify recipient details, and send directly via Gmail or your default mail app.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Close mail composer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto flex-1">
          <IntroMailComposer prefill={prefill} compact />
        </div>
      </div>
    </div>
  );
};

export const IntroMailView: React.FC<{
  prefill?: IntroMailPrefill | null;
}> = ({ prefill }) => {
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[var(--brand-primary)]">
            Introduction Mail Composer
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Send VTI Group &amp; Valves Olin Trading LLC vendor introductions, dealership invites, and project follow-ups with official PDF links.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={VTI_ASSETS.companyProfilePdf}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            Profile PDF
          </a>
          <a
            href={VTI_ASSETS.cataloguePdf}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            Catalogue PDF
          </a>
        </div>
      </div>
      <IntroMailComposer prefill={prefill} />
    </div>
  );
};
