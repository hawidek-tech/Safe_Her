import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface Prefs {
  highContrast: boolean;
  textScale: number; // percent
  reducedMotion: boolean;
  readAloud: boolean;
}

const DEFAULTS: Prefs = { highContrast: false, textScale: 100, reducedMotion: false, readAloud: true };
const KEY = 'sh_prefs';

interface PrefsCtx {
  prefs: Prefs;
  update: (p: Partial<Prefs>) => void;
}

const Ctx = createContext<PrefsCtx | null>(null);

/** Accessibility preferences. Stored locally (work before sign-in) and synced to settings for survivors. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(() => {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    } catch {
      return DEFAULTS;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('hc', prefs.highContrast);
    root.classList.toggle('rm', prefs.reducedMotion);
    root.style.setProperty('--text-scale', String(prefs.textScale / 100));
    localStorage.setItem(KEY, JSON.stringify(prefs));
  }, [prefs]);

  // Stable identity: consumers may call `update` from effects without re-triggering them.
  const update = useCallback(
    (p: Partial<Prefs>) =>
      setPrefs((prev) => ((Object.keys(p) as (keyof Prefs)[]).every((k) => prev[k] === p[k]) ? prev : { ...prev, ...p })),
    [],
  );
  const value = useMemo(() => ({ prefs, update }), [prefs, update]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePrefs must be used inside PreferencesProvider');
  return c;
}
