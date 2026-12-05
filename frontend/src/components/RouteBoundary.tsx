import { Component, Suspense, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n';
import { Alert, Button, Spinner } from './ui';

function LoadError() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <Alert tone="warning" title={t('routeError.title')}>
        <p>{t('routeError.body')}</p>
        <ul className="mt-2 flex flex-wrap gap-3 font-semibold">
          <li><Link className="underline" to="/get-help">{t('nav.getHelp')}</Link></li>
          <li><Link className="underline" to="/safety">{t('nav.offline')}</Link></li>
        </ul>
        <Button size="sm" className="mt-4" icon={<RefreshCw className="size-4" />} onClick={() => window.location.reload()}>{t('common.retry')}</Button>
      </Alert>
    </div>
  );
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <LoadError /> : this.props.children;
  }
}

/**
 * Wraps a layout's <Outlet/>: while a lazily loaded page downloads, the header (with Quick exit) stays on screen,
 * and if the download fails (e.g. offline, not cached yet) the user gets offline-safe links instead of a blank page.
 */
export function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <Boundary key={pathname}>
      <Suspense fallback={<Spinner />}>{children}</Suspense>
    </Boundary>
  );
}
