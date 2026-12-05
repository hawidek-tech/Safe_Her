import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Spinner } from './components/ui';
import PublicLayout from './layouts/PublicLayout';
import DashboardLayout from './layouts/DashboardLayout';
import { GuestOnly, ProtectedRoute } from './routes/ProtectedRoute';
import { EmergencyProvider } from './contexts/EmergencyContext';
import { useQuickExitShortcut } from './hooks/misc';
import { useAuth } from './contexts/AuthContext';
// Eager: needed instantly or without internet (landing, danger help, offline safety info, SOS).
import Landing from './pages/public/Landing';
import { About, NotFound, Privacy } from './pages/public/InfoPages';
import { PublicServices, SafetyInfo, Simulator, Track } from './pages/public/PublicTools';
import { GetHelp, SilentSignals } from './pages/public/GetHelp';
import Emergency from './pages/survivor/Emergency';

// Lazy: loaded on demand, then prefetched on idle (see usePrefetch) so the service worker caches them for offline use.
const publicChunks = {
  auth: () => import('./pages/public/Auth'),
  report: () => import('./pages/public/PublicReport'),
  help: () => import('./pages/public/HelpPages'),
  learn: () => import('./pages/public/Learn'),
  kids: () => import('./pages/public/Kids'),
  responder: () => import('./pages/responder/Responder'),
};
const survivorChunks = {
  dashboard: () => import('./pages/survivor/Dashboard'),
  contacts: () => import('./pages/survivor/Contacts'),
  reports: () => import('./pages/survivor/Reports'),
  support: () => import('./pages/survivor/SupportPages'),
  settings: () => import('./pages/survivor/Settings'),
  plan: () => import('./pages/survivor/SafetyPlan'),
};
const Login = lazy(() => publicChunks.auth().then((m) => ({ default: m.Login })));
const Register = lazy(() => publicChunks.auth().then((m) => ({ default: m.Register })));
const PublicReport = lazy(() => publicChunks.report().then((m) => ({ default: m.PublicReport })));
const TrackReport = lazy(() => publicChunks.report().then((m) => ({ default: m.TrackReport })));
const DigitalSafety = lazy(() => publicChunks.help().then((m) => ({ default: m.DigitalSafety })));
const NearbyHelp = lazy(() => publicChunks.help().then((m) => ({ default: m.NearbyHelp })));
const Learn = lazy(publicChunks.learn);
const Kids = lazy(publicChunks.kids);
const ResponderApply = lazy(() => publicChunks.responder().then((m) => ({ default: m.ResponderApply })));
const Dashboard = lazy(survivorChunks.dashboard);
const Contacts = lazy(survivorChunks.contacts);
const Reports = lazy(() => survivorChunks.reports().then((m) => ({ default: m.Reports })));
const NewReport = lazy(() => survivorChunks.reports().then((m) => ({ default: m.NewReport })));
const Services = lazy(() => survivorChunks.support().then((m) => ({ default: m.Services })));
const Referrals = lazy(() => survivorChunks.support().then((m) => ({ default: m.Referrals })));
const Assistant = lazy(() => survivorChunks.support().then((m) => ({ default: m.Assistant })));
const Settings = lazy(survivorChunks.settings);
const SafetyPlan = lazy(survivorChunks.plan);

/**
 * After the first render, quietly download the lazy pages on idle so they open instantly and work offline
 * (the service worker caches them). Skipped when the browser asks to save data.
 */
function usePrefetch(role?: string) {
  useEffect(() => {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav.connection?.saveData) return;
    const chunks = [...Object.values(publicChunks), ...(role === 'SURVIVOR' ? Object.values(survivorChunks) : [])];
    const run = () => chunks.forEach((load) => load().catch(() => undefined));
    const w = window as Window & { requestIdleCallback?: Window['requestIdleCallback'] };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(run, { timeout: 5000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(run, 2000);
    return () => clearTimeout(id);
  }, [role]);
}
// Staff portals are lazy-loaded so survivors never download charting/admin code.
const org = () => import('./pages/org/OrgPages');
const adm = () => import('./pages/admin/AdminPages');
const OrgDashboard = lazy(() => org().then((m) => ({ default: m.OrgDashboard })));
const OrgReferrals = lazy(() => org().then((m) => ({ default: m.OrgReferrals })));
const OrgProfile = lazy(() => org().then((m) => ({ default: m.OrgProfile })));
const AdminDashboard = lazy(() => adm().then((m) => ({ default: m.AdminDashboard })));
const AdminUsers = lazy(() => adm().then((m) => ({ default: m.AdminUsers })));
const AdminOrganizations = lazy(() => adm().then((m) => ({ default: m.AdminOrganizations })));
const AdminReferrals = lazy(() => adm().then((m) => ({ default: m.AdminReferrals })));
const AdminReports = lazy(() => adm().then((m) => ({ default: m.AdminReports })));
const AdminEmergencies = lazy(() => adm().then((m) => ({ default: m.AdminEmergencies })));
const AdminAuditLogs = lazy(() => adm().then((m) => ({ default: m.AdminAuditLogs })));
const admX = () => import('./pages/admin/AdminExtra');
const AdminResponders = lazy(() => admX().then((m) => ({ default: m.AdminResponders })));
const AdminCallbacks = lazy(() => admX().then((m) => ({ default: m.AdminCallbacks })));
const AdminSystem = lazy(() => admX().then((m) => ({ default: m.AdminSystem })));
const ResponderPortal = lazy(() => import('./pages/responder/Responder').then((m) => ({ default: m.ResponderPortal })));

function SurvivorShell() {
  return (
    <EmergencyProvider>
      <Outlet />
    </EmergencyProvider>
  );
}

export default function App() {
  useQuickExitShortcut();
  usePrefetch(useAuth().user?.role);
  return (
    <Suspense fallback={<Spinner />}>
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
        <Route path="about" element={<About />} />
        <Route path="services" element={<PublicServices />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="safety" element={<SafetyInfo />} />
        <Route path="track/:token" element={<Track />} />
        <Route path="report" element={<PublicReport />} />
        <Route path="report/track" element={<TrackReport />} />
        <Route path="help-nearby" element={<NearbyHelp />} />
        <Route path="digital-safety" element={<DigitalSafety />} />
        <Route path="responders/apply" element={<ResponderApply />} />
        <Route path="get-help" element={<GetHelp />} />
        <Route path="silent-signals" element={<SilentSignals />} />
        <Route path="learn" element={<Learn />} />
        <Route path="kids" element={<Kids />} />
        <Route element={<GuestOnly />}>
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['SURVIVOR']} />}>
        <Route element={<SurvivorShell />}>
          <Route element={<DashboardLayout />}>
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="dashboard/emergency" element={<Emergency />} />
            <Route path="dashboard/contacts" element={<Contacts />} />
            <Route path="dashboard/reports" element={<Reports />} />
            <Route path="dashboard/reports/new" element={<NewReport />} />
            <Route path="dashboard/services" element={<Services />} />
            <Route path="dashboard/referrals" element={<Referrals />} />
            <Route path="dashboard/assistant" element={<Assistant />} />
            <Route path="dashboard/settings" element={<Settings />} />
            <Route path="dashboard/safety-plan" element={<SafetyPlan />} />
            <Route path="dashboard/nearby" element={<NearbyHelp />} />
            <Route path="simulator" element={<Simulator />} />
          </Route>
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['ORG_STAFF']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="organization" element={<Navigate to="/organization/dashboard" replace />} />
          <Route path="organization/dashboard" element={<OrgDashboard />} />
          <Route path="organization/referrals" element={<OrgReferrals />} />
          <Route path="organization/profile" element={<OrgProfile />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['ADMIN']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="admin/dashboard" element={<AdminDashboard />} />
          <Route path="admin/users" element={<AdminUsers />} />
          <Route path="admin/organizations" element={<AdminOrganizations />} />
          <Route path="admin/referrals" element={<AdminReferrals />} />
          <Route path="admin/reports" element={<AdminReports />} />
          <Route path="admin/emergencies" element={<AdminEmergencies />} />
          <Route path="admin/audit-logs" element={<AdminAuditLogs />} />
          <Route path="admin/responders" element={<AdminResponders />} />
          <Route path="admin/callbacks" element={<AdminCallbacks />} />
          <Route path="admin/system" element={<AdminSystem />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute roles={['RESPONDER_APPLICANT', 'VERIFIED_VOLUNTEER', 'SUPPORT_WORKER']} />}>
        <Route element={<DashboardLayout />}>
          <Route path="responder" element={<ResponderPortal />} />
        </Route>
      </Route>

      <Route element={<PublicLayout />}>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
