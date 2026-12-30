import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { clearAccessToken, googleSignIn, initAuth } from './lib/auth';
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
import { IndiaCoverageMap } from './components/IndiaCoverageMap';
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

const WorkspaceRouter: React.FC = () => {
  const { loading, needsSheetSetup, route, branding } = useMis();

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
      {route === 'network_map' && <IndiaCoverageMap />}
      {route === 'dealers' && <DealersModule />}
      {route === 'prospects' && <ProspectsModule />}
      {route === 'projects' && <ProjectsModule />}
      {route === 'accounts' && <AccountsModule />}
      {route === 'orders' && <ContractorOrdersModule />}
      {route === 'bids' && <BidResultsModule />}
      {route === 'travel' && <TravelPlansModule />}
      {route === 'visit_reports' && <VisitReportsModule />}
      {route === 'activities' && <ActivitiesModule />}
      {route === 'reports' && <ReportsView />}
      {route === 'admin' && <AdminView />}
      <ConfirmModal />
      <ConflictModal />
      <ToastContainer />
    </AppShell>
  );
};

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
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
    const unsubscribe = initAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setAuthNotice(null);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
        setIsLoggingIn(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
        setIsLoggingIn(false);
      },
      (message) => {
        setAuthNotice(message);
      }
    );
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setNeedsAuth(false);
        setIsLoggingIn(false);
      }
      // If result is null, the browser is redirecting to Google OAuth and initAuth() completes login on return.
    } catch (err) {
      const msg = (err as Error)?.message || '';
      setAuthNotice(msg || 'Sign-in failed. Please try again.');
      setIsLoggingIn(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[var(--brand-primary)] flex flex-col items-center justify-center gap-4 text-white">
        <BrandLogo branding={branding} size="lg" />
        <div className="w-6 h-6 border-2 border-white/25 border-t-[var(--brand-accent)] rounded-full animate-spin" />
      </div>
    );
  }

  if (needsAuth || !user) {
    return (
      <SignedOutLanding
        branding={branding}
        onSignIn={() => void handleLogin()}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  return (
    <MisProvider
      firebaseUser={user}
      initialBranding={branding}
      onBrandingChange={(b) => setBranding(b)}
      onUnauthorized={() => {
        clearAccessToken();
        setUser(null);
        setNeedsAuth(true);
        setAuthNotice('Your Google Sheets session expired. Please sign in again.');
      }}
    >
      <WorkspaceRouter />
    </MisProvider>
  );
}
