import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BookHeart, Building2, ClipboardList, FileText, HeartHandshake, Home, Inbox, LayoutDashboard, LogOut, Menu,
  MessageCircleHeart, ScrollText, Settings, ShieldAlert, Siren, Smartphone, UserCog, Users, X,
} from 'lucide-react';
import { useI18n } from '../i18n';
import { useAuth } from '../contexts/AuthContext';
import { LanguageSwitcher, Logo, OfflineBanner, QuickExitButton, TranslationNote } from '../components/brand';
import { Badge, cx } from '../components/ui';
import { disconnectRealtime } from '../hooks/misc';
import type { Role } from '../types';

interface Item {
  to: string;
  key: string;
  icon: ReactNode;
  end?: boolean;
}

const NAV: Record<Role, Item[]> = {
  SURVIVOR: [
    { to: '/dashboard', key: 'nav.dashboard', icon: <Home />, end: true },
    { to: '/dashboard/emergency', key: 'nav.emergency', icon: <Siren /> },
    { to: '/dashboard/contacts', key: 'nav.contacts', icon: <Users /> },
    { to: '/dashboard/reports', key: 'nav.reports', icon: <FileText /> },
    { to: '/dashboard/services', key: 'nav.services', icon: <HeartHandshake /> },
    { to: '/dashboard/referrals', key: 'nav.referrals', icon: <ClipboardList /> },
    { to: '/dashboard/assistant', key: 'nav.assistant', icon: <MessageCircleHeart /> },
    { to: '/safety', key: 'nav.offline', icon: <BookHeart /> },
    { to: '/simulator', key: 'nav.simulator', icon: <Smartphone /> },
    { to: '/dashboard/settings', key: 'nav.settings', icon: <Settings /> },
  ],
  ORG_STAFF: [
    { to: '/organization/dashboard', key: 'nav.orgDashboard', icon: <LayoutDashboard /> },
    { to: '/organization/referrals', key: 'nav.orgReferrals', icon: <Inbox /> },
    { to: '/organization/profile', key: 'nav.orgProfile', icon: <Building2 /> },
  ],
  ADMIN: [
    { to: '/admin/dashboard', key: 'nav.adminDashboard', icon: <LayoutDashboard /> },
    { to: '/admin/users', key: 'nav.adminUsers', icon: <UserCog /> },
    { to: '/admin/organizations', key: 'nav.adminOrgs', icon: <Building2 /> },
    { to: '/admin/referrals', key: 'nav.adminReferrals', icon: <ClipboardList /> },
    { to: '/admin/reports', key: 'nav.adminReports', icon: <ShieldAlert /> },
    { to: '/admin/emergencies', key: 'nav.adminEmergencies', icon: <Activity /> },
    { to: '/admin/audit-logs', key: 'nav.adminAudit', icon: <ScrollText /> },
  ],
};

export default function DashboardLayout() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setOpen(false);
  }, [loc.pathname]);
  if (!user) return null;
  const items = NAV[user.role];

  const signOut = async () => {
    disconnectRealtime();
    await logout();
    nav('/login', { replace: true });
  };

  const NavList = (
    <nav aria-label="Dashboard" className="space-y-0.5">
      {items.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end={i.end}
          className={({ isActive }) =>
            cx(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.93rem] font-medium transition-colors [&_svg]:size-[1.15rem]',
              isActive ? 'bg-juniper-700 text-white' : 'text-ink-soft hover:bg-sand hover:text-ink',
              i.to === '/dashboard/emergency' && 'text-ember-600',
            )
          }
        >
          {i.icon}
          {t(i.key)}
        </NavLink>
      ))}
    </nav>
  );

  const roleLabel = user.role === 'ADMIN' ? 'Admin' : user.role === 'ORG_STAFF' ? user.organization?.name : null;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        {t('common.skipToContent')}
      </a>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-white/70 px-4 py-5 lg:flex">
        <div className="px-2">
          <Logo to="/" />
        </div>
        {roleLabel && (
          <div className="mx-2 mt-4">
            <Badge tone="juniper">{roleLabel}</Badge>
          </div>
        )}
        <div className="mt-6 flex-1 overflow-y-auto">{NavList}</div>
        <div className="space-y-3 border-t border-line pt-4">
          <p className="truncate px-2 text-sm text-ink-soft">{user.displayName}</p>
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[0.93rem] font-medium text-ink-soft hover:bg-sand">
            <LogOut className="size-[1.15rem]" /> {t('common.signOut')}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <OfflineBanner />
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-line bg-linen/90 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <button className="grid size-10 place-items-center rounded-xl border border-line bg-white" onClick={() => setOpen(true)} aria-label={t('common.menu')} aria-expanded={open}>
              <Menu className="size-5" />
            </button>
            <Logo to="/" compact />
          </div>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            <LanguageSwitcher className="hidden sm:inline-flex" />
            {user.role === 'SURVIVOR' && (
              <Link to="/dashboard/emergency" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ember-600 px-3.5 text-sm font-bold text-white hover:bg-ember-700 sm:hidden">
                <Siren className="size-4" /> SOS
              </Link>
            )}
            <QuickExitButton />
          </div>
        </header>

        {/* Mobile drawer */}
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={t('common.menu')}>
            <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
            <div className="fade-up absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-linen px-4 py-5 shadow-xl">
              <div className="mb-5 flex items-center justify-between px-2">
                <Logo to="/" />
                <button onClick={() => setOpen(false)} className="grid size-10 place-items-center rounded-xl hover:bg-sand" aria-label={t('common.close')}>
                  <X className="size-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">{NavList}</div>
              <div className="space-y-3 border-t border-line pt-4">
                <LanguageSwitcher />
                <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 font-medium text-ink-soft hover:bg-sand">
                  <LogOut className="size-[1.15rem]" /> {t('common.signOut')}
                </button>
              </div>
            </div>
          </div>
        )}

        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
        <footer className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
          <TranslationNote />
        </footer>
      </div>
    </div>
  );
}
