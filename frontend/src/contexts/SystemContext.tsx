import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { FlaskConical } from 'lucide-react';
import { systemService } from '../services';
import { useI18n } from '../i18n';
import type { SystemStatus } from '../types';

const Ctx = createContext<SystemStatus | null>(null);

/** Loads the public system status once: drives the DEMO label and simulated-channel notices. */
export function SystemProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  useEffect(() => {
    systemService.status().then(setStatus).catch(() => setStatus(null));
  }, []);
  return <Ctx.Provider value={status}>{children}</Ctx.Provider>;
}

export const useSystem = () => useContext(Ctx);
export const useIsDemo = () => useContext(Ctx)?.mode !== 'production';

/** Slim, always-visible DEMO label so fictional data is never mistaken for real services. */
export function DemoBanner() {
  const status = useSystem();
  const { t } = useI18n();
  if (!status || status.mode !== 'demo') return null;
  return (
    <div role="note" className="flex items-center justify-center gap-2 bg-plum-900 px-4 py-1.5 text-center text-xs font-medium text-plum-100">
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      {t('demo.banner')}
    </div>
  );
}
