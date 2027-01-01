import React, { useEffect, useState } from 'react';
import {
  getAccessToken,
  googleSignIn,
  handleTokenExpired,
  initAuth,
  logout,
  type AuthSnapshot,
} from './lib/auth';
import { api } from './lib/api';
import {
  DEFAULT_BRANDING,
  applyBrandingToDocument,
  type BrandSettings,
} from './shared/branding';
import { MisProvider, useMis } from './context/MisContext';
import { SignedOutLanding } from './components/SignedOutLanding';
import { SheetSetupScreen } from './components/SheetSetupScreen';
import { BrandLogo } from './components/BrandLogo';
import { AppShell } from './components/AppShell';
import {
  ConfirmModal,
  ConflictModal,
  ToastContainer,
} from './components/ConfirmAndConflictModals';
import { DashboardView } from './components/DashboardView';
import {
  AccountsModule,
  DealersModule,
  ProjectsModule,
  ProspectsModule,
} from './components/modules/CoreMarketModules';
import {
  ActivitiesModule,
  BidResultsModule,
  ContractorOrdersModule,
  TravelPlansModule,
  VisitReportsModule,
} from './components/modules/ExecutionModules';
import { ReportsView } from './components/modules/ReportsView';
import { AdminView } from './components/modules/AdminView';
import {
  IntroMailModal,
  IntroMailView,
  type IntroMailPrefill,
} from './components/IntroMailComposer';
import { CompanyProfileView } from './components/modules/CompanyProfileView';
import { ZohoPipelineView } from './components/modules/ZohoPipelineView';
import { ExhibitionsView } from './components/modules/ExhibitionsView';
import { TendersHubView } from './components/modules/TendersHubView';

const WorkspaceRouter: React.FC = () => {
  const { loading, needsSheetSetup, route, branding } = useMis();
  const [mailPrefill, setMailPrefill] = useState<IntroMailPrefill | null>(null);
  const [mailModalOpen, setMailModalOpen] = useState(false);

  const openIntroMail = (prefill: IntroMailPrefill) => {
    setMailPrefill(prefill);
    setMailModalOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--brand-canvas)] flex flex-col items-center justify-center gap-4">
        <BrandLogo branding={branding} size="lg" />
        <div className="w-7 h-7 border-2 border-[var(--brand-primary)] border-t-[var(--brand-accent)] rounded-full animate-spin" />
        <div className="text-sm font-medium text-[var(--brand-primary)]">
          Connecting to Google Sheets...
        </div>
      </div>
    );
  }

  if (needsSheetSetup) {
    return <SheetSetupScreen />;
  }

  return (
    <AppShell>
      {route === 'dashboard' && <DashboardView />}
      {route === 'network_map' && (
        <DealersModule key="dealers-map" initialTab="map" onOpenIntroMail={openIntroMail} />
      )}
      {route === 'pipeline' && <ZohoPipelineView onOpenIntroMail={openIntroMail} />}
      {route === 'dealers' && (
        <DealersModule key="dealers-reg" initialTab="register" onOpenIntroMail={openIntroMail} />
      )}
      {route === 'prospects' && <ProspectsModule onOpenIntroMail={openIntroMail} />}
      {route === 'projects' && <ProjectsModule onOpenIntroMail={openIntroMail} />}
      {route === 'accounts' && <AccountsModule onOpenIntroMail={openIntroMail} />}
      {route === 'orders' && <ContractorOrdersModule />}
      {route === 'bids' && <BidResultsModule />}
      {route === 'tenders' && <TendersHubView onOpenIntroMail={openIntroMail} />}
      {route === 'intro_mail' && <IntroMailView prefill={mailPrefill} />}
      {route === 'company_profile' && <CompanyProfileView onOpenIntroMail={openIntroMail} />}
      {route === 'exhibitions' && <ExhibitionsView onOpenIntroMail={openIntroMail} />}
      {route === 'travel' && <TravelPlansModule />}
      {route === 'visit_reports' && <VisitReportsModule />}
      {route === 'activities' && <ActivitiesModule />}
      {route === 'reports' && <ReportsView />}
      {route === 'admin' && <AdminView />}
      <IntroMailModal
        open={mailModalOpen}
        prefill={mailPrefill}
        onClose={() => setMailModalOpen(false)}
      />
      <ConfirmModal />
      <ConflictModal />
      <ToastContainer />
    </AppShell>
  );
};

export default function App() {
  const [authSnapshot, setAuthSnapshot] = useState<AuthSnapshot>({
    state: 'INITIALISING',
    user: null,
    hasToken: false,
    error: null,
  });
  const [branding, setBranding] = useState<BrandSettings>(DEFAULT_BRANDING);

  useEffect(() => {
    applyBrandingToDocument(DEFAULT_BRANDING);
    api
      .getBranding()
      .then((res) => {
        if (res?.branding) {
          setBranding(res.branding);
          applyBrandingToDocument(res.branding);
        }
      })
      .catch(() => {
        // Use default branding if offline
      });
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth((snapshot) => {
      setAuthSnapshot(snapshot);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    try {
      await googleSignIn();
      // State updates flow through initAuth listeners for both popup and redirect modes.
    } catch {
      // Error state and user-facing message are emitted by auth.ts.
    }
  };

  if (authSnapshot.state === 'INITIALISING' || authSnapshot.state === 'GOOGLE_TOKEN_PENDING') {
    return (
      <div className="min-h-screen bg-[var(--brand-primary)] flex flex-col items-center justify-center gap-4 text-white">
        <BrandLogo branding={branding} size="lg" />
        <div className="w-6 h-6 border-2 border-white/25 border-t-[var(--brand-accent)] rounded-full animate-spin" />
        <div className="text-xs font-medium text-slate-200">
          {authSnapshot.state === 'GOOGLE_TOKEN_PENDING'
            ? 'Authorizing Google Sheets access...'
            : 'Restoring sign-in session...'}
        </div>
      </div>
    );
  }

  const activeToken = getAccessToken();
  if (authSnapshot.state !== 'AUTHENTICATED' || !authSnapshot.user || !activeToken) {
    const isNeedsTokenOnly = authSnapshot.state === 'FIREBASE_AUTHENTICATED';
    const notice =
      authSnapshot.error ||
      (isNeedsTokenOnly
        ? 'Your Google account is signed in. Click below to authorize Google Sheets access for this session.'
        : null);

    return (
      <SignedOutLanding
        branding={branding}
        onSignIn={() => void handleLogin()}
        onSignOut={authSnapshot.user ? () => void logout() : undefined}
        signedInEmail={authSnapshot.user?.email || null}
        isSigningIn={false}
        notice={notice}
        buttonLabel={isNeedsTokenOnly ? 'Reconnect Google Sheets' : 'Sign in with Google'}
      />
    );
  }

  return (
    <MisProvider
      firebaseUser={authSnapshot.user}
      initialBranding={branding}
      onBrandingChange={(b) => setBranding(b)}
      onUnauthorized={() => {
        handleTokenExpired();
      }}
    >
      <WorkspaceRouter />
    </MisProvider>
  );
}
