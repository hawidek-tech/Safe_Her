import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import enBase, { type Dict } from './en';
import am from './am';
import om from './om';
import ti from './ti';
import enExt, { type ExtDict } from './ext/en';
import amExt from './ext/am';
import omExt from './ext/om';
import tiExt from './ext/ti';
import enHelp, { type HelpDict } from './help/en';
import amHelp from './help/am';
import omHelp from './help/om';
import tiHelp from './help/ti';

export type Lang = 'en' | 'am' | 'om' | 'ti';

export const LANGUAGES: { code: Lang; native: string; english: string; speech: string; locale: string }[] = [
  { code: 'en', native: 'English', english: 'English', speech: 'en-US', locale: 'en-GB' },
  { code: 'am', native: 'አማርኛ', english: 'Amharic', speech: 'am-ET', locale: 'am-ET' },
  { code: 'om', native: 'Afaan Oromoo', english: 'Oromo', speech: 'om-ET', locale: 'om-ET' },
  { code: 'ti', native: 'ትግርኛ', english: 'Tigrinya', speech: 'ti-ET', locale: 'ti-ET' },
];

type FullDict = Dict & ExtDict & HelpDict;

/** Deep merge so extension files can add keys inside existing sections (e.g. nav, services.category). */
function merge<T>(base: unknown, ext: unknown): T {
  if (!ext || typeof ext !== 'object' || Array.isArray(ext)) return (ext ?? base) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(ext as Record<string, unknown>)) {
    out[k] = k in out && typeof out[k] === 'object' && !Array.isArray(out[k]) ? merge<unknown>(out[k], v) : v;
  }
  return out as T;
}

const en = merge<FullDict>(merge<FullDict>(enBase, enExt), enHelp);
export const DICTS: Record<Lang, FullDict> = {
  en,
  am: merge<FullDict>(merge<FullDict>(am, amExt), amHelp),
  om: merge<FullDict>(merge<FullDict>(om, omExt), omHelp),
  ti: merge<FullDict>(merge<FullDict>(ti, tiExt), tiHelp),
};
const STORAGE_KEY = 'sh_lang';

function lookup(dict: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), dict);
}

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let v = lookup(DICTS[lang], key);
  if (typeof v !== 'string') v = lookup(en, key); // fallback to English
  if (typeof v !== 'string') return key;
  return vars ? v.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? '')) : v;
}

interface I18nCtx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  /** Raw access for arrays/objects (e.g. lists of principles). */
  raw: <T = unknown>(key: string) => T;
  formatDate: (d: string | Date, opts?: Intl.DateTimeFormatOptions) => string;
  speechLang: string;
}

const Ctx = createContext<I18nCtx | null>(null);

function initialLang(): Lang {
  const saved = localStorage.getItem(STORAGE_KEY) as Lang | null;
  if (saved && saved in DICTS) return saved;
  const nav = navigator.language?.slice(0, 2) as Lang;
  return nav in DICTS ? nav : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(STORAGE_KEY, l);
    setLangState(l);
  }, []);

  const value = useMemo<I18nCtx>(() => {
    const meta = LANGUAGES.find((l) => l.code === lang)!;
    return {
      lang,
      setLang,
      t: (key, vars) => translate(lang, key, vars),
      raw: <T,>(key: string) => (lookup(DICTS[lang], key) ?? lookup(en, key)) as T,
      formatDate: (d, opts = { dateStyle: 'medium', timeStyle: 'short' }) => {
        const date = typeof d === 'string' ? new Date(d) : d;
        try {
          return new Intl.DateTimeFormat(meta.locale, opts).format(date);
        } catch {
          return new Intl.DateTimeFormat('en-GB', opts).format(date);
        }
      },
      speechLang: meta.speech,
    };
  }, [lang, setLang]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useI18n must be used inside I18nProvider');
  return c;
}
