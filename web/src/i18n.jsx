import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { EN } from './i18n.en';

const LANG_KEY = 'scholarflow.lang';

const LangContext = createContext({ lang: 'zh', setLang: () => {}, t: (s) => s });

export function readLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

function interpolate(text, vars) {
  if (!vars) return text;
  return String(text).replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(readLang);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* storage disabled */
    }
  }, [lang]);

  const t = useCallback(
    (zh, vars) => {
      let out = zh;
      if (lang === 'en') {
        if (Object.prototype.hasOwnProperty.call(EN, zh)) out = EN[zh];
        else if (import.meta.env.DEV) console.warn('[i18n] missing translation:', zh);
      }
      return interpolate(out, vars);
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, t]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useI18n = () => useContext(LangContext);
