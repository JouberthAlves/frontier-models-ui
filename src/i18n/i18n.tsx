import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { pt, type Dict } from './pt';
import { en } from './en';

export type Lang = 'pt' | 'en';

const STORAGE_KEY = 'fm-lang';
const DICTS: Record<Lang, Dict> = { pt, en };
const LOCALES: Record<Lang, string> = { pt: 'pt-BR', en: 'en' };

/** Each language has its address, where the site stands at the root of its own: a link that is sent opens, and is shown
 *  in a chat, in the language it was copied in (src/entry/head.ts). */
const PATHS: Record<Lang, string> | null = import.meta.env.BASE_URL === '/' ? { pt: '/', en: '/en/' } : null;

interface I18nValue {
  lang: Lang;
  t: Dict;
  setLang: (lang: Lang) => void;
  /** Number in the active language, with a fixed count of decimals. */
  number: (value: number, decimals?: number) => string;
  /** "A, B and C" in the active language. */
  list: (names: string[]) => string;
  /** The same, with each name apart. */
  listParts: (names: string[]) => { type: 'element' | 'literal'; value: string }[];
}

const I18nContext = createContext<I18nValue | null>(null);

/** With a word joiner "GPT-6.3" stays on one line. */
const whole = (name: string) => name.replaceAll('-', '-\u2060');

function initialLang(): Lang {
  if (PATHS && /^\/en\/?$/.test(window.location.pathname)) return 'en';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'pt' || stored === 'en') return stored;
  } catch {
    /* storage blocked */
  }
  return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const t = DICTS[lang];

  useEffect(() => {
    document.documentElement.lang = LOCALES[lang];
    document.querySelector('meta[name="description"]')?.setAttribute('content', t.meta.description);
    const correct = () => {
      const { pathname, search, hash } = window.location;
      if (PATHS && pathname !== PATHS[lang]) window.history.replaceState(window.history.state, '', PATHS[lang] + search + hash);
    };
    correct();
    // Back and forward may bring the address of before another language was chosen.
    window.addEventListener('popstate', correct);
    return () => window.removeEventListener('popstate', correct);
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
      list: names => new Intl.ListFormat(LOCALES[lang]).format(names.map(whole)),
      listParts: names => new Intl.ListFormat(LOCALES[lang]).formatToParts(names.map(whole))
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
