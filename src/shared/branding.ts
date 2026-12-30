export type LogoBackgroundMode = 'black' | 'transparent' | 'white';

export interface BrandSettings {
  companyName: string;
  companySubtitle: string;
  logoUrl: string;
  logoBg: LogoBackgroundMode;
  logoHeightPx: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  accentStrongColor: string;
  canvasColor: string;
  surfaceColor: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_LOGO_URL = '/assets/aistudio/logo_png_6e333f83.jpeg';

export const DEFAULT_BRANDING: BrandSettings = {
  companyName: 'VTI GROUP',
  companySubtitle: 'VALVE TECH INDUSTRIES',
  logoUrl: DEFAULT_LOGO_URL,
  logoBg: 'black',
  logoHeightPx: 40,
  primaryColor: '#0B1D34',
  secondaryColor: '#173659',
  accentColor: '#D9A441',
  accentStrongColor: '#C8922E',
  canvasColor: '#F4F6F9',
  surfaceColor: '#FFFFFF',
};

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  colors: Pick<
    BrandSettings,
    | 'primaryColor'
    | 'secondaryColor'
    | 'accentColor'
    | 'accentStrongColor'
    | 'canvasColor'
    | 'surfaceColor'
  >;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'vti-navy-gold',
    name: 'VTI Classic Navy & Gold',
    description: 'Corporate navy shell with subtle golden engineering accents.',
    colors: {
      primaryColor: '#0B1D34',
      secondaryColor: '#173659',
      accentColor: '#D9A441',
      accentStrongColor: '#C8922E',
      canvasColor: '#F4F6F9',
      surfaceColor: '#FFFFFF',
    },
  },
  {
    id: 'vti-group-blue-orange',
    name: 'VTI Group Blue & Orange',
    description: 'Matched directly to the VTI Group emblem colors.',
    colors: {
      primaryColor: '#0D2554',
      secondaryColor: '#1B449C',
      accentColor: '#F26B1D',
      accentStrongColor: '#D4560E',
      canvasColor: '#F4F6FA',
      surfaceColor: '#FFFFFF',
    },
  },
  {
    id: 'steel-teal',
    name: 'Industrial Slate & Teal',
    description: 'Cool steel slate paired with crisp flow-control teal.',
    colors: {
      primaryColor: '#0F242A',
      secondaryColor: '#1C3F48',
      accentColor: '#2BA693',
      accentStrongColor: '#1E8273',
      canvasColor: '#F3F6F7',
      surfaceColor: '#FFFFFF',
    },
  },
  {
    id: 'charcoal-amber',
    name: 'Executive Charcoal & Amber',
    description: 'Minimal charcoal chrome with warm brass highlights.',
    colors: {
      primaryColor: '#181E24',
      secondaryColor: '#2A333C',
      accentColor: '#E09F3E',
      accentStrongColor: '#B87C22',
      canvasColor: '#F5F6F7',
      surfaceColor: '#FFFFFF',
    },
  },
  {
    id: 'royal-copper',
    name: 'Deep Royal & Copper',
    description: 'High-authority royal blue with muted industrial copper.',
    colors: {
      primaryColor: '#101F42',
      secondaryColor: '#1E3568',
      accentColor: '#D17A47',
      accentStrongColor: '#B05F31',
      canvasColor: '#F4F5F8',
      surfaceColor: '#FFFFFF',
    },
  },
];

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function isValidLogoUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (!v) return false;
  if (v.startsWith('/assets/')) return true;
  if (/^https?:\/\//i.test(v)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(v)) {
    return v.length <= 2_800_000; // ~2MB base64 cap
  }
  return false;
}

export function sanitizeBrandingInput(raw: Partial<BrandSettings>): BrandSettings {
  const clampHeight = (h: unknown) => {
    const n = Number(h);
    if (!Number.isFinite(n)) return DEFAULT_BRANDING.logoHeightPx;
    return Math.min(64, Math.max(24, Math.round(n)));
  };
  const validBg: LogoBackgroundMode =
    raw.logoBg === 'black' || raw.logoBg === 'white' || raw.logoBg === 'transparent'
      ? raw.logoBg
      : DEFAULT_BRANDING.logoBg;

  return {
    companyName: String(raw.companyName ?? DEFAULT_BRANDING.companyName).trim().slice(0, 60) || DEFAULT_BRANDING.companyName,
    companySubtitle: String(raw.companySubtitle ?? DEFAULT_BRANDING.companySubtitle).trim().slice(0, 80) || DEFAULT_BRANDING.companySubtitle,
    logoUrl: isValidLogoUrl(raw.logoUrl) ? raw.logoUrl.trim() : DEFAULT_BRANDING.logoUrl,
    logoBg: validBg,
    logoHeightPx: clampHeight(raw.logoHeightPx),
    primaryColor: isValidHexColor(raw.primaryColor) ? raw.primaryColor.trim() : DEFAULT_BRANDING.primaryColor,
    secondaryColor: isValidHexColor(raw.secondaryColor) ? raw.secondaryColor.trim() : DEFAULT_BRANDING.secondaryColor,
    accentColor: isValidHexColor(raw.accentColor) ? raw.accentColor.trim() : DEFAULT_BRANDING.accentColor,
    accentStrongColor: isValidHexColor(raw.accentStrongColor) ? raw.accentStrongColor.trim() : DEFAULT_BRANDING.accentStrongColor,
    canvasColor: isValidHexColor(raw.canvasColor) ? raw.canvasColor.trim() : DEFAULT_BRANDING.canvasColor,
    surfaceColor: isValidHexColor(raw.surfaceColor) ? raw.surfaceColor.trim() : DEFAULT_BRANDING.surfaceColor,
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export function applyBrandingToDocument(branding: BrandSettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', branding.primaryColor);
  root.style.setProperty('--brand-secondary', branding.secondaryColor);
  root.style.setProperty('--brand-accent', branding.accentColor);
  root.style.setProperty('--brand-accent-strong', branding.accentStrongColor);
  root.style.setProperty('--brand-canvas', branding.canvasColor);
  root.style.setProperty('--brand-surface', branding.surfaceColor);
}
