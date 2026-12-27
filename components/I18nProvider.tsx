"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  TRANSLATIONS,
  UI_LANG_COOKIE,
  type UiLang,
  normalizeUiLang,
} from "@/lib/i18n";

interface I18nContextValue {
  lang: UiLang;
  t: (typeof TRANSLATIONS)[UiLang];
  setLang: (next: UiLang | string) => void;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  t: TRANSLATIONS.en,
  setLang: () => {},
});

export function I18nProvider({
  initialLang,
  children,
}: {
  initialLang: UiLang;
  children: ReactNode;
}) {
  const [lang, setLangState] = useState<UiLang>(initialLang);

  const setLang = useCallback((next: UiLang | string) => {
    const normalized = normalizeUiLang(next);
    setLangState(normalized);
    if (typeof document !== "undefined") {
      document.cookie = `${UI_LANG_COOKIE}=${normalized}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = normalized;
    }
  }, []);

  const value = useMemo(
    () => ({
      lang,
      t: TRANSLATIONS[lang],
      setLang,
    }),
    [lang, setLang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
