import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Menu, Phone, X } from 'lucide-react';
import { useI18n } from '../i18n';
import { RouteBoundary } from '../components/RouteBoundary';
import { useAuth, homeFor } from '../contexts/AuthContext';
import { LanguageSwitcher, Logo, OfflineBanner, QuickExitButton, Tibeb, TranslationNote } from '../components/brand';
import { cx } from '../components/ui';
import { DemoBanner } from '../contexts/SystemContext';

export default function PublicLayout() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const links = [
    { to: '/report', label: t('nav.reportPublic') },
    { to: '/services', label: t('nav.services') },
    { to: '/help-nearby', label: t('nav.nearby') },
    { to: '/safety', label: t('nav.offline') },
  ];
  const footerLinks = [
    { to: '/get-help', label: t('nav.getHelp') },
    ...links,
    { to: '/learn', label: t('nav.learn') },
    { to: '/kids', label: t('nav.kids') },
    { to: '/silent-signals', label: t('nav.silentSignals') },
    { to: '/about', label: t('nav.about') },
    { to: '/digital-safety', label: t('nav.digitalSafety') },
    { to: '/report/track', label: t('nav.trackReport') },
    { to: '/responders/apply', label: t('nav.responderApply') },
    { to: '/privacy', label: t('nav.privacy') },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
        {t('common.skipToContent')}
      </a>
      <DemoBanner />
      <OfflineBanner />
      <header className="sticky top-0 z-40 border-b border-line/70 bg-linen/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="hidden min-w-0 items-center gap-0.5 xl:flex">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cx('rounded-lg px-2.5 py-1 text-center text-sm font-medium leading-tight', isActive ? 'text-plum-700' : 'text-ink-soft hover:text-ink')}>
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <LanguageSwitcher className="hidden sm:inline-flex" />
            {user ? (
              <Link to={homeFor(user.role)} className="hidden h-10 items-center rounded-xl bg-plum-700 px-4 text-sm font-semibold text-white hover:bg-plum-800 sm:inline-flex">
                {t('nav.dashboard')}
              </Link>
            ) : (
              <Link to="/login" className="hidden h-10 items-center whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-plum-700 hover:bg-plum-50 sm:inline-flex">
                {t('nav.login')}
              </Link>
            )}
            <QuickExitButton />
            <button className="grid size-10 place-items-center rounded-xl border border-line bg-white xl:hidden" aria-expanded={open} aria-controls="mobile-nav" onClick={() => setOpen((v) => !v)} aria-label={t('common.menu')}>
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav id="mobile-nav" aria-label="Mobile" className="border-t border-line bg-linen px-4 pb-4 pt-2 xl:hidden">
            {footerLinks.map((l) => (
              <NavLink key={l.to} to={l.to} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-3 font-medium text-ink hover:bg-sand">
                {l.label}
              </NavLink>
            ))}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3">
              <LanguageSwitcher />
              {user ? (
                <Link to={homeFor(user.role)} onClick={() => setOpen(false)} className="inline-flex h-10 items-center rounded-xl bg-plum-700 px-4 text-sm font-semibold text-white">
                  {t('nav.dashboard')}
                </Link>
              ) : (
                <>
                  <Link to="/login" onClick={() => setOpen(false)} className="inline-flex h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-semibold">
                    {t('nav.login')}
                  </Link>
                  <Link to="/register" onClick={() => setOpen(false)} className="inline-flex h-10 items-center rounded-xl bg-plum-700 px-4 text-sm font-semibold text-white">
                    {t('nav.register')}
                  </Link>
                </>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main" className="flex-1">
        <RouteBoundary>
          <Outlet />
        </RouteBoundary>
      </main>

      <footer className="mt-16 bg-plum-900 text-plum-100">
        <Tibeb />
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 text-white">
              <span className="font-display text-xl font-semibold">SafeHer</span>
              <span className="text-sm text-plum-300">— {t('app.tagline')}</span>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-plum-200">{t('footer.about')}</p>
            <p className="flex items-start gap-2 text-sm font-medium text-rose-100">
              <Phone className="mt-0.5 size-4 shrink-0" aria-hidden /> {t('footer.disclaimer')}
            </p>
          </div>
          <nav aria-label="Footer" className="space-y-2 text-sm">
            {[...footerLinks, { to: '/register', label: t('nav.register') }, { to: '/login', label: t('nav.login') }].map((l) => (
              <Link key={l.to} to={l.to} className="block text-plum-200 hover:text-white">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="space-y-3 text-sm text-plum-200">
            <p>{t('quickExit.note')}</p>
            <p className="text-plum-300">{t('footer.rights')}</p>
            <div className="[&_p]:text-plum-300">
              <TranslationNote />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
