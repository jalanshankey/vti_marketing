import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Save,
  ShieldAlert,
  Undo2,
  Upload,
} from 'lucide-react';
import { useMis } from '../../context/MisContext';
import {
  DEFAULT_BRANDING,
  DEFAULT_LOGO_URL,
  THEME_PRESETS,
  applyBrandingToDocument,
  isValidHexColor,
  isValidLogoUrl,
  type BrandSettings,
  type LogoBackgroundMode,
} from '../../shared/branding';
import { formatDateTime } from '../../shared/calculations';
import { BrandLogo } from '../BrandLogo';

interface ColorFieldDef {
  key: keyof Pick<
    BrandSettings,
    | 'primaryColor'
    | 'secondaryColor'
    | 'accentColor'
    | 'accentStrongColor'
    | 'canvasColor'
    | 'surfaceColor'
  >;
  label: string;
  description: string;
}

const COLOR_FIELDS: ColorFieldDef[] = [
  {
    key: 'primaryColor',
    label: 'Primary Shell Color',
    description: 'Sidebar background, hero banner, headings & avatar badge.',
  },
  {
    key: 'secondaryColor',
    label: 'Secondary Active Color',
    description: 'Active navigation highlight & secondary chart bars.',
  },
  {
    key: 'accentColor',
    label: 'Primary Accent',
    description: 'Active nav icons, primary CTA buttons & highlight labels.',
  },
  {
    key: 'accentStrongColor',
    label: 'Strong Accent / Charts',
    description: 'Hover states, role labels & comparison chart series.',
  },
  {
    key: 'canvasColor',
    label: 'Page Canvas Background',
    description: 'Main workspace backdrop behind cards and tables.',
  },
  {
    key: 'surfaceColor',
    label: 'Surface / Header Color',
    description: 'Top header bar and elevated surface tint.',
  },
];

const LOGO_BG_OPTIONS: { value: LogoBackgroundMode; label: string; hint: string }[] = [
  { value: 'black', label: 'Dark / Black', hint: 'Best for logos with black backgrounds' },
  { value: 'transparent', label: 'Transparent', hint: 'Best for PNG/WebP with no background' },
  { value: 'white', label: 'White Frame', hint: 'Best for dark logos on light backdrops' },
];

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export const BrandingTab: React.FC = () => {
  const { branding, saveBranding, permissions, requestConfirm, notify } = useMis();
  const canEdit = permissions.canEditConfig;

  const [draft, setDraft] = useState<BrandSettings>(branding);
  const [hexInputs, setHexInputs] = useState<Record<string, string>>({
    primaryColor: branding.primaryColor,
    secondaryColor: branding.secondaryColor,
    accentColor: branding.accentColor,
    accentStrongColor: branding.accentStrongColor,
    canvasColor: branding.canvasColor,
    surfaceColor: branding.surfaceColor,
  });
  const [logoUrlInput, setLogoUrlInput] = useState(branding.logoUrl);
  const [saving, setSaving] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const latestSavedRef = useRef<BrandSettings>(branding);

  useEffect(() => {
    latestSavedRef.current = branding;
    setDraft(branding);
    setLogoUrlInput(branding.logoUrl);
    setHexInputs({
      primaryColor: branding.primaryColor,
      secondaryColor: branding.secondaryColor,
      accentColor: branding.accentColor,
      accentStrongColor: branding.accentStrongColor,
      canvasColor: branding.canvasColor,
      surfaceColor: branding.surfaceColor,
    });
    setUrlError(null);
  }, [branding]);

  // Apply live preview immediately while editing; revert to saved branding on unmount
  useEffect(() => {
    applyBrandingToDocument(draft);
    return () => {
      applyBrandingToDocument(latestSavedRef.current);
    };
  }, [draft]);

  const isDirty = useMemo(() => {
    return (
      draft.companyName !== branding.companyName ||
      draft.companySubtitle !== branding.companySubtitle ||
      draft.logoUrl !== branding.logoUrl ||
      draft.logoBg !== branding.logoBg ||
      draft.logoHeightPx !== branding.logoHeightPx ||
      draft.primaryColor !== branding.primaryColor ||
      draft.secondaryColor !== branding.secondaryColor ||
      draft.accentColor !== branding.accentColor ||
      draft.accentStrongColor !== branding.accentStrongColor ||
      draft.canvasColor !== branding.canvasColor ||
      draft.surfaceColor !== branding.surfaceColor
    );
  }, [draft, branding]);

  const hasInvalidColor = useMemo(() => {
    return COLOR_FIELDS.some((f) => !isValidHexColor(hexInputs[f.key]));
  }, [hexInputs]);

  const updateColor = (key: ColorFieldDef['key'], rawValue: string) => {
    setHexInputs((prev) => ({ ...prev, [key]: rawValue }));
    if (isValidHexColor(rawValue)) {
      setDraft((prev) => ({ ...prev, [key]: rawValue.toUpperCase() }));
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({ ...prev, ...preset.colors }));
    setHexInputs({ ...preset.colors });
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      notify('Please upload a PNG, JPEG, WebP, or GIF image file.', 'error');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      notify('Logo image must be 2 MB or smaller.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!isValidLogoUrl(result)) {
        notify('Selected image could not be processed. Please try another file.', 'error');
        return;
      }
      setUrlError(null);
      setLogoUrlInput(result);
      setDraft((prev) => ({ ...prev, logoUrl: result }));
      notify('Logo loaded into live preview. Save to apply for all users.', 'info');
    };
    reader.onerror = () => {
      notify('Failed to read the selected image file.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleLogoUrlChange = (value: string) => {
    setLogoUrlInput(value);
    const trimmed = value.trim();
    if (!trimmed) {
      setUrlError('Logo URL cannot be empty.');
      return;
    }
    if (!isValidLogoUrl(trimmed)) {
      setUrlError('Use an https:// URL, /assets/ path, or uploaded PNG/JPEG/WebP/GIF image.');
      return;
    }
    setUrlError(null);
    setDraft((prev) => ({ ...prev, logoUrl: trimmed }));
  };

  const handleDiscard = () => {
    setDraft(branding);
    setLogoUrlInput(branding.logoUrl);
    setHexInputs({
      primaryColor: branding.primaryColor,
      secondaryColor: branding.secondaryColor,
      accentColor: branding.accentColor,
      accentStrongColor: branding.accentStrongColor,
      canvasColor: branding.canvasColor,
      surfaceColor: branding.surfaceColor,
    });
    setUrlError(null);
    applyBrandingToDocument(branding);
  };

  const handleResetLogo = () => {
    setUrlError(null);
    setLogoUrlInput(DEFAULT_LOGO_URL);
    setDraft((prev) => ({
      ...prev,
      logoUrl: DEFAULT_LOGO_URL,
      logoBg: DEFAULT_BRANDING.logoBg,
      logoHeightPx: DEFAULT_BRANDING.logoHeightPx,
    }));
  };

  const handleResetTheme = () => {
    const defaultColors = {
      primaryColor: DEFAULT_BRANDING.primaryColor,
      secondaryColor: DEFAULT_BRANDING.secondaryColor,
      accentColor: DEFAULT_BRANDING.accentColor,
      accentStrongColor: DEFAULT_BRANDING.accentStrongColor,
      canvasColor: DEFAULT_BRANDING.canvasColor,
      surfaceColor: DEFAULT_BRANDING.surfaceColor,
    };
    setDraft((prev) => ({ ...prev, ...defaultColors }));
    setHexInputs(defaultColors);
  };

  const handleSave = () => {
    if (!canEdit || hasInvalidColor || urlError) return;
    requestConfirm({
      title: 'Apply Branding & Theme for All Users?',
      description:
        'Saves the updated logo, company labels, and color palette to the server and pushes the new theme immediately to every connected user.',
      confirmLabel: 'Save & Apply',
      onConfirm: async () => {
        setSaving(true);
        try {
          const saved = await saveBranding(draft);
          latestSavedRef.current = saved;
        } finally {
          setSaving(false);
        }
      },
    });
  };

  const activePresetId = useMemo(() => {
    return (
      THEME_PRESETS.find(
        (p) =>
          p.colors.primaryColor.toLowerCase() === draft.primaryColor.toLowerCase() &&
          p.colors.secondaryColor.toLowerCase() === draft.secondaryColor.toLowerCase() &&
          p.colors.accentColor.toLowerCase() === draft.accentColor.toLowerCase() &&
          p.colors.accentStrongColor.toLowerCase() === draft.accentStrongColor.toLowerCase() &&
          p.colors.canvasColor.toLowerCase() === draft.canvasColor.toLowerCase() &&
          p.colors.surfaceColor.toLowerCase() === draft.surfaceColor.toLowerCase()
      )?.id || null
    );
  }, [draft]);

  const isUploadedDataUrl = draft.logoUrl.startsWith('data:image/');

  return (
    <div className="space-y-6">
      {!canEdit && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex items-center gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            You are viewing branding settings in read-only mode. Only Administrators can save logo
            or theme changes for all users.
          </span>
        </div>
      )}

      {/* Top Row: Live Preview + Action Summary */}
      <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--brand-primary)]">Live Brand Preview</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes preview live across the app. Click Save &amp; Apply to publish to all users.
            </p>
          </div>
          {branding.updatedAt && (
            <div className="text-[11px] text-slate-500 font-mono">
              Last saved {formatDateTime(branding.updatedAt)}
              {branding.updatedBy ? ` · ${branding.updatedBy}` : ''}
            </div>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Simulated sidebar + header slice */}
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 flex flex-col">
            <div
              className="p-4 flex flex-col gap-3 flex-1"
              style={{ backgroundColor: draft.primaryColor }}
            >
              <div>
                <BrandLogo branding={draft} size="md" />
                <div className="text-[10px] tracking-[0.16em] text-slate-300/80 mt-2 uppercase">
                  {draft.companySubtitle}
                </div>
              </div>
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div
                  className="px-3 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-2"
                  style={{ backgroundColor: draft.secondaryColor }}
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: draft.accentColor }}
                  />
                  Management Dashboard
                </div>
                <div className="px-3 py-1.5 rounded-lg text-xs text-slate-300">
                  Dealer Register
                </div>
              </div>
            </div>
          </div>

          {/* Simulated workspace slice */}
          <div
            className="lg:col-span-7 rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-4"
            style={{ backgroundColor: draft.canvasColor }}
          >
            <div
              className="rounded-lg border border-slate-200 px-4 py-2.5 flex items-center justify-between"
              style={{ backgroundColor: draft.surfaceColor }}
            >
              <span className="text-xs font-semibold" style={{ color: draft.primaryColor }}>
                {draft.companyName} / Dashboard
              </span>
              <span
                className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center"
                style={{ backgroundColor: draft.primaryColor, color: draft.accentColor }}
              >
                V
              </span>
            </div>

            <div
              className="rounded-lg p-4 text-white flex flex-wrap items-center justify-between gap-3"
              style={{ backgroundColor: draft.primaryColor }}
            >
              <div>
                <div
                  className="text-[10px] uppercase tracking-[0.14em] font-semibold"
                  style={{ color: draft.accentColor }}
                >
                  Active Theme Sample
                </div>
                <div className="text-sm font-bold mt-0.5">
                  India Market Development Overview
                </div>
              </div>
              <span
                className="px-3 py-1.5 rounded-lg text-[11px] font-bold"
                style={{ backgroundColor: draft.accentColor, color: draft.primaryColor }}
              >
                Primary Action
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              <span className="text-slate-500">Chart series:</span>
              <span
                className="inline-flex items-center gap-1.5 font-medium"
                style={{ color: draft.primaryColor }}
              >
                <span
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: draft.primaryColor }}
                />
                Primary
              </span>
              <span
                className="inline-flex items-center gap-1.5 font-medium"
                style={{ color: draft.secondaryColor }}
              >
                <span
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: draft.secondaryColor }}
                />
                Secondary
              </span>
              <span
                className="inline-flex items-center gap-1.5 font-medium"
                style={{ color: draft.accentStrongColor }}
              >
                <span
                  className="w-3 h-3 rounded-sm"
                  style={{ backgroundColor: draft.accentStrongColor }}
                />
                Accent
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Editor Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Logo & Identity Card */}
        <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[var(--brand-primary)] flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-[var(--brand-accent-strong)]" />
              Logo &amp; Brand Identity
            </h3>
            <button
              type="button"
              disabled={!canEdit}
              onClick={handleResetLogo}
              className="text-xs font-medium text-slate-600 hover:text-[var(--brand-primary)] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset to Default Logo
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Name
              </label>
              <input
                type="text"
                maxLength={60}
                disabled={!canEdit}
                value={draft.companyName}
                onChange={(e) => setDraft((p) => ({ ...p, companyName: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)] disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Company Subtitle
              </label>
              <input
                type="text"
                maxLength={80}
                disabled={!canEdit}
                value={draft.companySubtitle}
                onChange={(e) => setDraft((p) => ({ ...p, companySubtitle: e.target.value }))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)] disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* Upload new logo */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Upload Logo Image
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleLogoFileChange}
              />
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload PNG / JPEG / WebP
              </button>
              <span className="text-[11px] text-slate-500">
                Max 2 MB. Stored securely on the server config.
              </span>
            </div>
          </div>

          {/* Logo URL input */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Or Logo Image URL
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={isUploadedDataUrl ? '' : logoUrlInput}
              onChange={(e) => handleLogoUrlChange(e.target.value)}
              placeholder={
                isUploadedDataUrl
                  ? 'Using uploaded image (paste an https:// URL to replace)'
                  : 'https://example.com/logo.png or /assets/...'
              }
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--brand-primary)] disabled:bg-slate-100"
            />
            {urlError && <p className="text-[11px] text-red-700 mt-1">{urlError}</p>}
          </div>

          {/* Logo frame mode */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">
              Logo Background Frame
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {LOGO_BG_OPTIONS.map((opt) => {
                const selected = draft.logoBg === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setDraft((p) => ({ ...p, logoBg: opt.value }))}
                    className={`text-left px-3 py-2.5 rounded-lg border text-xs transition-colors disabled:opacity-50 cursor-pointer ${
                      selected
                        ? 'border-[var(--brand-primary)] bg-slate-50 ring-1 ring-[var(--brand-primary)]'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold text-[var(--brand-primary)]">{opt.label}</div>
                    <div className="text-[10px] text-slate-500 mt-0.5 leading-snug">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Logo height slider */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label className="font-semibold text-slate-700">Sidebar Logo Height</label>
              <span className="font-mono text-slate-600 tabular-nums">{draft.logoHeightPx}px</span>
            </div>
            <input
              type="range"
              min={24}
              max={64}
              step={2}
              disabled={!canEdit}
              value={draft.logoHeightPx}
              onChange={(e) =>
                setDraft((p) => ({ ...p, logoHeightPx: Number(e.target.value) }))
              }
              className="w-full accent-[var(--brand-primary)] disabled:opacity-40"
            />
          </div>
        </div>

        {/* Colors & Theme Card */}
        <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[var(--brand-primary)] flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--brand-accent-strong)]" />
              Theme Presets &amp; Custom Colors
            </h3>
            <button
              type="button"
              disabled={!canEdit}
              onClick={handleResetTheme}
              className="text-xs font-medium text-slate-600 hover:text-[var(--brand-primary)] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Default Theme
            </button>
          </div>

          {/* Preset Swatches */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Quick Theme Presets
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const isSelected = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => applyPreset(preset.id)}
                    className={`text-left p-3 rounded-lg border transition-colors disabled:opacity-50 cursor-pointer ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-slate-50 ring-1 ring-[var(--brand-primary)]'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">{preset.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </div>
                    <div className="flex items-center gap-1.5 mt-2">
                      {[
                        preset.colors.primaryColor,
                        preset.colors.secondaryColor,
                        preset.colors.accentColor,
                        preset.colors.accentStrongColor,
                        preset.colors.canvasColor,
                      ].map((hex, i) => (
                        <span
                          key={`${preset.id}-${i}`}
                          className="w-5 h-5 rounded border border-slate-300/70"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 leading-snug">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Color Pickers */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700">
              Custom Hex Palette
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {COLOR_FIELDS.map((field) => {
                const value = hexInputs[field.key] ?? '';
                const valid = isValidHexColor(value);
                return (
                  <div
                    key={field.key}
                    className="border border-slate-200 rounded-lg p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">{field.label}</span>
                      <input
                        type="color"
                        disabled={!canEdit}
                        value={draft[field.key]}
                        onChange={(e) => updateColor(field.key, e.target.value)}
                        aria-label={field.label}
                        className="w-7 h-7 rounded border border-slate-300 cursor-pointer disabled:opacity-40 bg-transparent p-0"
                      />
                    </div>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={value}
                      onChange={(e) => updateColor(field.key, e.target.value)}
                      maxLength={7}
                      className={`w-full px-2.5 py-1.5 text-xs font-mono border rounded-md focus:outline-none disabled:bg-slate-100 ${
                        valid ? 'border-slate-200' : 'border-red-400 bg-red-50'
                      }`}
                    />
                    <p className="text-[10px] text-slate-500 leading-snug">
                      {field.description}
                    </p>
                  </div>
                );
              })}
            </div>
            {hasInvalidColor && (
              <p className="text-[11px] text-red-700">
                Enter valid 6-digit hex colors (for example, #0B1D34).
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Action Bar */}
      <div className="bg-[var(--brand-surface)] border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          {isDirty
            ? 'Unsaved preview active. Save to persist and broadcast to all connected users.'
            : 'All users are currently seeing this saved theme and logo.'}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={!isDirty || saving}
            onClick={handleDiscard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Discard Preview
          </button>
          <button
            type="button"
            disabled={!canEdit || !isDirty || hasInvalidColor || Boolean(urlError) || saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-40 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save & Apply for All Users'}
          </button>
        </div>
      </div>
    </div>
  );
};
