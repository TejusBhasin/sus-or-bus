import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import { lazy, Suspense, useEffect } from 'react';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import TabBar from './components/susbus/TabBar';
import CookieConsent from './components/susbus/CookieConsent';
import AccountSync from './components/AccountSync';
import AnnouncementPopup from './components/susbus/AnnouncementPopup';
import HiddenAiNotice from './components/HiddenAiNotice';
// Loaded up front so tapping Settings or a sign-in button opens instantly
import Settings from '@/pages/Settings';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import Mfa from '@/pages/Mfa';
import Account from '@/pages/Account';
// Loaded up front too, because the footer links to them from every page
import Extension from '@/pages/Extension';
import Terms from '@/pages/Terms';
import Privacy from '@/pages/Privacy';
import Faq from '@/pages/Faq';
import AiPolicy from '@/pages/AiPolicy';
import Brand from '@/pages/Brand';
import Enterprise from '@/pages/Enterprise';
import HumanCheckModal from '@/components/HumanCheckModal';
// Add page imports here (lazy-loaded so the app opens fast)
//
// A page chunk can fail to arrive for a moment while the preview server is
// restarting or the network drops, which surfaced as "Failed to fetch
// dynamically imported module" and a blank screen. One quiet retry turns that
// into a page that simply takes a moment longer.
const lazyWithRetry = (loader) =>
  lazy(() =>
    loader().catch(
      () => new Promise((resolve) => setTimeout(resolve, 700)).then(loader)
    )
  );

const Home = lazyWithRetry(() => import('./pages/Home'));
const Report = lazyWithRetry(() => import('@/pages/Report'));
const QuickLinks = lazyWithRetry(() => import('@/pages/QuickLinks'));
const CacGame = lazyWithRetry(() => import('@/pages/CacGame'));
const History = lazyWithRetry(() => import('@/pages/History'));
const Dashboard = lazyWithRetry(() => import('@/pages/Dashboard'));
const DeveloperDocs = lazyWithRetry(() => import('@/pages/DeveloperDocs'));
const Captcha = lazyWithRetry(() => import('@/pages/Captcha'));
import { LanguageProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/theme';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-border border-t-foreground rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <>
      <AnimatedRoutes />
      <AccountSync />
      <TabBar />
    </>
  );
};

const AnimatedRoutes = () => {
  return (
    <Suspense fallback={
      <div className="fixed inset-0 flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-border border-t-foreground rounded-full animate-spin"></div>
      </div>
    }>
      <Routes>
            {/* Auth (platform-managed: email, Google, Microsoft, Apple) */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/mfa" element={<Mfa />} />
            {/* Add your page Route elements here */}
            <Route path="/terms" element={<Terms />} />
            <Route path="/ai-policy" element={<AiPolicy />} />
            <Route path="/brand" element={<Brand />} />
            <Route path="/enterprise" element={<Enterprise />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/FAQ" element={<Faq />} />
            <Route path="/extension" element={<Extension />} />
            <Route path="/developers" element={<DeveloperDocs />} />
            {/* Hidden trial page for the human check: not linked from anywhere */}
            <Route path="/capcha" element={<Captcha />} />
            <Route path="/quicklinks" element={<QuickLinks />} />
            <Route path="/quicklinks/play" element={<CacGame />} />
            <Route path="/caclinks" element={<Navigate to="/quicklinks" replace />} />
            <Route path="/caclinks/play" element={<Navigate to="/quicklinks/play" replace />} />
            <Route path="/history" element={<History />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/account" element={<Account />} />
            <Route path="/" element={<Home />} />
            <Route path="/report/:id" element={<Report />} />
            <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Suspense>
  );
};


function App() {
  // Fetch the rest of the pages in the background, so tapping one later is instant.
  useEffect(() => {
    const prefetch = () => {
      // Background warm-up only: a failed prefetch must never surface as an error.
      import('./pages/Report').catch(() => {});
      import('./pages/QuickLinks').catch(() => {});
      import('./pages/CacGame').catch(() => {});
      import('./pages/History').catch(() => {});
      import('./pages/Dashboard').catch(() => {});
    };
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(prefetch, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(prefetch, 1500);
    return () => clearTimeout(id);
  }, []);

  return (
    <ThemeProvider>
    <LanguageProvider>
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <HiddenAiNotice />
          <AuthenticatedApp />
          <HumanCheckModal />
          <AnnouncementPopup />
          <CookieConsent />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
    </LanguageProvider>
    </ThemeProvider>
  )
}

export default App