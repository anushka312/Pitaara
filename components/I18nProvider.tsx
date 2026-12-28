"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  EN_STRINGS,
  UI_LANG_COOKIE,
  UI_PACK_STORAGE_PREFIX,
  buildI18nCopy,
  getBuiltInStrings,
  isBuiltInUiLang,
  normalizeUiLang,
  type I18nCopy,
  type UiLang,
  type UiStringMap,
} from "@/lib/i18n";

interface CachedPack {
  strings: Partial<UiStringMap>;
  model: string;
}

interface I18nContextValue {
  lang: UiLang;
  t: I18nCopy;
  translatingLang: boolean;
  translationModel: string | null;
  translationError: string | null;
  setLang: (next: UiLang | string) => void;
  applyTranslatedPack: (
    next: UiLang | string,
    strings: Partial<UiStringMap>,
    model?: string
  ) => void;
  loadLanguageWithSarvam: (next: UiLang | string) => Promise<{
    ok: boolean;
    model?: string;
    cached?: boolean;
    error?: string;
  }>;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en-IN",
  t: buildI18nCopy(EN_STRINGS),
  translatingLang: false,
  translationModel: "builtin",
  translationError: null,
  setLang: () => {},
  applyTranslatedPack: () => {},
  loadLanguageWithSarvam: async () => ({ ok: false }),
});

function persistLangCookie(code: UiLang) {
  if (typeof document !== "undefined") {
    document.cookie = `${UI_LANG_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
    document.documentElement.lang = code;
  }
}

function readCachedPack(code: UiLang): CachedPack | null {
  if (typeof window === "undefined" || isBuiltInUiLang(code)) return null;
  try {
    const raw = window.localStorage.getItem(`${UI_PACK_STORAGE_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPack;
    if (parsed && parsed.strings && typeof parsed.strings === "object") {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCachedPack(code: UiLang, pack: CachedPack) {
  if (typeof window === "undefined" || isBuiltInUiLang(code)) return;
  try {
    window.localStorage.setItem(
      `${UI_PACK_STORAGE_PREFIX}${code}`,
      JSON.stringify(pack)
    );
  } catch {
    // ignore quota errors
  }
}

export function I18nProvider({
  initialLang,
  children,
}: {
  initialLang: UiLang | string;
  children: ReactNode;
}) {
  const normalizedInitial = normalizeUiLang(initialLang);
  const [lang, setLangState] = useState<UiLang>(normalizedInitial);
  const [customStrings, setCustomStrings] = useState<Partial<UiStringMap> | null>(null);
  const [translationModel, setTranslationModel] = useState<string | null>(
    isBuiltInUiLang(normalizedInitial) ? "builtin" : null
  );
  const [translatingLang, setTranslatingLang] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const applyTranslatedPack = useCallback(
    (next: UiLang | string, strings: Partial<UiStringMap>, model = "sarvam-105b") => {
      const code = normalizeUiLang(next);
      setLangState(code);
      persistLangCookie(code);
      if (isBuiltInUiLang(code)) {
        setCustomStrings(null);
        setTranslationModel("builtin");
      } else {
        setCustomStrings(strings);
        setTranslationModel(model);
        writeCachedPack(code, { strings, model });
      }
      setTranslationError(null);
    },
    []
  );

  const loadLanguageWithSarvam = useCallback(
    async (
      next: UiLang | string
    ): Promise<{ ok: boolean; model?: string; cached?: boolean; error?: string }> => {
      const code = normalizeUiLang(next);
      setTranslationError(null);

      if (isBuiltInUiLang(code)) {
        setLangState(code);
        setCustomStrings(null);
        setTranslationModel("builtin");
        persistLangCookie(code);
        return { ok: true, model: "builtin", cached: true };
      }

      const cached = readCachedPack(code);
      if (cached) {
        setLangState(code);
        setCustomStrings(cached.strings);
        setTranslationModel(cached.model);
        persistLangCookie(code);
        return { ok: true, model: cached.model, cached: true };
      }

      setTranslatingLang(true);
      try {
        const res = await fetch("/api/i18n/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target_language: code }),
        });
        const data = (await res.json()) as {
          strings?: Partial<UiStringMap>;
          model?: string;
          cached?: boolean;
          error?: string;
        };
        if (!res.ok || !data.strings) {
          const msg =
            data.error ?? "Could not translate the app right now. Please try again.";
          setTranslationError(msg);
          return { ok: false, error: msg };
        }
        const usedModel = data.model ?? "sarvam-105b";
        applyTranslatedPack(code, data.strings, usedModel);
        return { ok: true, model: usedModel, cached: Boolean(data.cached) };
      } catch {
        const msg = "Could not reach the server to translate the app.";
        setTranslationError(msg);
        return { ok: false, error: msg };
      } finally {
        setTranslatingLang(false);
      }
    },
    [applyTranslatedPack]
  );

  // Hydrate cached Sarvam pack on mount if user previously picked a non-builtin language
  useEffect(() => {
    if (isBuiltInUiLang(normalizedInitial)) return;
    let cancelled = false;
    const cached = readCachedPack(normalizedInitial);
    if (cached) {
      queueMicrotask(() => {
        if (cancelled) return;
        setCustomStrings(cached.strings);
        setTranslationModel(cached.model);
      });
      return () => {
        cancelled = true;
      };
    }

    fetch("/api/i18n/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target_language: normalizedInitial }),
    })
      .then(async (res) => {
        if (cancelled || !res.ok) return;
        const data = (await res.json()) as {
          strings?: Partial<UiStringMap>;
          model?: string;
        };
        if (cancelled || !data.strings) return;
        const usedModel = data.model ?? "sarvam-105b";
        setCustomStrings(data.strings);
        setTranslationModel(usedModel);
        writeCachedPack(normalizedInitial, { strings: data.strings, model: usedModel });
      })
      .catch(() => {
        // Keep English baseline silently if offline on initial mount
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedInitial]);

  const setLang = useCallback(
    (next: UiLang | string) => {
      const code = normalizeUiLang(next);
      persistLangCookie(code);
      if (isBuiltInUiLang(code)) {
        setLangState(code);
        setCustomStrings(null);
        setTranslationModel("builtin");
        setTranslationError(null);
      } else {
        const cached = readCachedPack(code);
        setLangState(code);
        if (cached) {
          setCustomStrings(cached.strings);
          setTranslationModel(cached.model);
          setTranslationError(null);
        } else {
          void loadLanguageWithSarvam(code);
        }
      }
    },
    [loadLanguageWithSarvam]
  );

  const t = useMemo(() => {
    if (isBuiltInUiLang(lang)) {
      return buildI18nCopy(getBuiltInStrings(lang));
    }
    return buildI18nCopy(customStrings ?? EN_STRINGS);
  }, [customStrings, lang]);

  const value = useMemo(
    () => ({
      lang,
      t,
      translatingLang,
      translationModel,
      translationError,
      setLang,
      applyTranslatedPack,
      loadLanguageWithSarvam,
    }),
    [
      applyTranslatedPack,
      lang,
      loadLanguageWithSarvam,
      setLang,
      t,
      translatingLang,
      translationError,
      translationModel,
    ]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
