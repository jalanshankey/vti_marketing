import React from 'react';
import { ShieldCheck, FileSpreadsheet, Users, MapPin } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { BrandSettings } from '../shared/branding';

interface SignedOutLandingProps {
  branding: BrandSettings;
  onSignIn: () => void;
  onSignOut?: () => void;
  signedInEmail?: string | null;
  isSigningIn: boolean;
  notice: string | null;
  buttonLabel?: string;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  branding,
  onSignIn,
  onSignOut,
  signedInEmail,
  isSigningIn,
  notice,
  buttonLabel = 'Sign in with Google',
}) => {
  return (
    <div className="min-h-screen bg-[var(--brand-canvas)] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[46%] bg-[var(--brand-primary)] text-white flex flex-col justify-between p-8 sm:p-12 lg:p-16 relative overflow-hidden">
        <div
          className="absolute -right-24 -top-24 w-96 h-96 rounded-full border pointer-events-none opacity-20"
          style={{ borderColor: 'var(--brand-accent)' }}
        />
        <div
          className="absolute -right-12 -top-12 w-72 h-72 rounded-full border pointer-events-none opacity-15"
          style={{ borderColor: 'var(--brand-accent)' }}
        />
        <div className="relative z-10">
          <BrandLogo branding={branding} size="lg" />
          <div className="text-xs tracking-[0.22em] text-[#9FB4C9] mt-3">
            {branding.companySubtitle}
          </div>
        </div>

        <div className="relative z-10 my-12 lg:my-0 max-w-lg">
          <div className="text-xs font-semibold tracking-[0.18em] text-[var(--brand-accent)] uppercase mb-4">
            India Market Development MIS
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight text-white [text-wrap:balance]">
            Dealership network, project pipeline, and live sales execution.
          </h1>
          <p className="mt-4 text-sm sm:text-base text-[#BAC9DA] leading-relaxed">
            Centralized industrial CRM built for Valve Tech Industries to manage
            existing dealers, qualify prospects, track sector opportunities across
            India, and synchronize live with Google Sheets.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-6 pt-8 border-t border-white/10">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-white">Google Sheets Backend</div>
                <div className="text-xs text-[#9FB4C9] mt-0.5">
                  Two-way live sync across dedicated worksheet tabs
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Users className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-white">Role-Based Access</div>
                <div className="text-xs text-[#9FB4C9] mt-0.5">
                  Multi-user editing with version conflict protection
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-white">Pan-India Coverage</div>
                <div className="text-xs text-[#9FB4C9] mt-0.5">
                  Interactive state coverage, dealers, and visit map
                </div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-white">Full Audit Trail</div>
                <div className="text-xs text-[#9FB4C9] mt-0.5">
                  Created-by and updated-by tracking on every row
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-[#7E96B0]">
          www.vtivalves.com · Internal Enterprise Platform
        </div>
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex items-center justify-center p-8 sm:p-12 lg:p-16">
        <div className="w-full max-w-md bg-[var(--brand-surface)] border border-slate-200 rounded-xl p-8 sm:p-10">
          <div className="text-xs font-semibold tracking-[0.14em] text-[var(--brand-accent-strong)] uppercase">
            Authorized Access
          </div>
          <h2 className="mt-2 text-2xl font-bold text-[var(--brand-primary)]">
            Sign in to {branding.companyName}
          </h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Connect with your Google account to access Valve Tech Industries&apos;
            live Google Sheets database, dashboards, and sales workflows.
          </p>

          <div className="mt-8">
            <button
              type="button"
              onClick={onSignIn}
              disabled={isSigningIn}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isSigningIn ? 'Signing in...' : buttonLabel}
                </span>
              </div>
            </button>
          </div>

          {notice && (
            <div className="mt-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              {notice}
            </div>
          )}

          {onSignOut && (
            <div className="mt-4 flex items-center justify-between gap-2 text-xs text-slate-500">
              <span className="truncate">
                {signedInEmail ? `Signed in as ${signedInEmail}` : 'Firebase session active'}
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="font-semibold text-[var(--brand-primary)] hover:underline whitespace-nowrap cursor-pointer"
              >
                Sign out
              </button>
            </div>
          )}

          <div className="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-500 space-y-2 leading-relaxed">
            <p>
              <strong className="text-slate-700">Google Sheets permission:</strong>{' '}
              Used exclusively to create, read, and update your designated VTI Master
              Spreadsheet tabs with explicit confirmation before changes.
            </p>
            <p>
              Your session token is held in memory only and never stored in browser
              storage.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
