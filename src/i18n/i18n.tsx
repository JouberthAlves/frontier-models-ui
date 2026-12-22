import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { pt, type Dict } from './pt';
import { en } from './en';

export type Lang = 'pt' | 'en';

const STORAGE_KEY = 'fm-lang';
const DICTS: Record<Lang, Dict> = { pt, en };
export const LOCALES: Record<Lang, string> = { pt: 'pt-BR', en: 'en' };

interface I18nValue {
  lang: Lang;
  t: Dict;
  setLang: (lang: Lang) => void;
  /** Number in the active language, with a fixed count of decimals. */
  number: (value: number, decimals?: number) => string;
  /** "A, B and C" in the active language. */
  list: (names: string[]) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function initialLang(): Lang {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'pt' || stored === 'en') return stored;
  } catch {
    /* storage blocked */
  }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

function setMeta(selector: string, value: string) {
  document.querySelectorAll<HTMLMetaElement>(selector).forEach(meta => meta.setAttribute('content', value));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const t = DICTS[lang];

  useEffect(() => {
    document.documentElement.lang = LOCALES[lang];
    setMeta('meta[name="description"]', t.meta.description);
    setMeta('meta[property="og:title"], meta[name="twitter:title"]', t.meta.title);
    setMeta('meta[property="og:description"], meta[name="twitter:description"]', t.meta.description);
    setMeta('meta[property="og:locale"]', lang === 'pt' ? 'pt_BR' : 'en_US');
  }, [lang, t]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage blocked */
    }
  }, []);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      t,
      setLang,
      number: (value, decimals = 0) => value.toLocaleString(LOCALES[lang], { minimumFractionDigits: decimals, maximumFractionDigits: decimals }),
      list: names => new Intl.ListFormat(LOCALES[lang]).format(names.map(name => name.replaceAll('-', '-\u2060'))) // word joiner: "GPT-6.3" stays on one line
    }),
    [lang, t, setLang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>');
  return value;
}
