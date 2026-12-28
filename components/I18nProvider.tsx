"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  cachedAt?: number;
}

export interface LoadLanguageResult {
  ok: boolean;
  model?: string;
  cached?: boolean;
  partial?: boolean;
  strings?: Partial<UiStringMap>;
  error?: string;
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
  loadLanguageWithSarvam: (
    next: UiLang | string,
    options?: { forceRefresh?: boolean }
  ) => Promise<LoadLanguageResult>;
}

const PACK_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const LEGACY_V1_PREFIX = "pitaara_ui_pack_v1:";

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

/**
 * Checks whether a translated string map actually contains meaningful non-English
 * translations before accepting or caching it for a non-English language.
 */
function hasEnoughTranslatedKeys(
  code: UiLang,
  strings: Partial<UiStringMap> | null | undefined
): boolean {
  if (!strings || typeof strings !== "object") return false;
  if (isBuiltInUiLang(code)) return true;

  const keys = Object.keys(EN_STRINGS) as Array<keyof UiStringMap>;
  let changed = 0;
  let present = 0;
  for (const key of keys) {
    const val = strings[key];
    if (typeof val === "string" && val.trim().length > 0) {
      present += 1;
      if (val.trim() !== EN_STRINGS[key].trim()) {
        changed += 1;
      }
    }
  }
  return present >= Math.floor(keys.length * 0.8) && changed >= Math.floor(keys.length * 0.5);
}

function readCachedPack(code: UiLang): CachedPack | null {
  if (typeof window === "undefined" || isBuiltInUiLang(code)) return null;
  try {
    // Clean up any poisoned v1 cache entry automatically
    window.localStorage.removeItem(`${LEGACY_V1_PREFIX}${code}`);

    const raw = window.localStorage.getItem(`${UI_PACK_STORAGE_PREFIX}${code}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedPack;
    if (!parsed || !parsed.strings || typeof parsed.strings !== "object") return null;
    if (parsed.cachedAt && Date.now() - parsed.cachedAt > PACK_TTL_MS) {
      window.localStorage.removeItem(`${UI_PACK_STORAGE_PREFIX}${code}`);
      return null;
    }
    if (!hasEnoughTranslatedKeys(code, parsed.strings)) {
      window.localStorage.removeItem(`${UI_PACK_STORAGE_PREFIX}${code}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedPack(code: UiLang, pack: CachedPack) {
  if (typeof window === "undefined" || isBuiltInUiLang(code)) return;
  if (!hasEnoughTranslatedKeys(code, pack.strings)) return;
  try {
    window.localStorage.setItem(
      `${UI_PACK_STORAGE_PREFIX}${code}`,
      JSON.stringify({ ...pack, cachedAt: Date.now() })
    );
  } catch {
    // ignore quota errors
  }
}

function removeCachedPack(code: UiLang) {
  if (typeof window === "undefined" || isBuiltInUiLang(code)) return;
  try {
    window.localStorage.removeItem(`${LEGACY_V1_PREFIX}${code}`);
    window.localStorage.removeItem(`${UI_PACK_STORAGE_PREFIX}${code}`);
  } catch {
    // ignore storage errors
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
  // Keyed by language code so one language's strings can NEVER leak into another
  const [packsByLang, setPacksByLang] = useState<Partial<Record<UiLang, CachedPack>>>({});
  const [translatingLang, setTranslatingLang] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  // Monotonic sequence id prevents out-of-order fetch responses from overwriting newer selections
  const requestSeqRef = useRef(0);

  const applyTranslatedPack = useCallback(
    (next: UiLang | string, strings: Partial<UiStringMap>, model = "sarvam-105b") => {
      const code = normalizeUiLang(next);
      persistLangCookie(code);
      if (isBuiltInUiLang(code)) {
        setLangState(code);
      } else {
        const pack: CachedPack = { strings, model, cachedAt: Date.now() };
        setPacksByLang((prev) => ({ ...prev, [code]: pack }));
        setLangState(code);
        writeCachedPack(code, pack);
      }
      setTranslationError(null);
    },
    []
  );

  const loadLanguageWithSarvam = useCallback(
    async (
      next: UiLang | string,
      options?: { forceRefresh?: boolean }
    ): Promise<LoadLanguageResult> => {
      const code = normalizeUiLang(next);
      const forceRefresh = Boolean(options?.forceRefresh);
      const seq = (requestSeqRef.current += 1);
      setTranslationError(null);

      if (isBuiltInUiLang(code)) {
        setTranslatingLang(false);
        setLangState(code);
        persistLangCookie(code);
        return {
          ok: true,
          model: "builtin",
          cached: true,
          strings: getBuiltInStrings(code),
        };
      }

      if (forceRefresh) {
        removeCachedPack(code);
      } else {
        const cached = readCachedPack(code);
        if (cached) {
          setTranslatingLang(false);
          setPacksByLang((prev) => ({ ...prev, [code]: cached }));
          setLangState(code);
          persistLangCookie(code);
          return {
            ok: true,
            model: cached.model,
            cached: true,
            strings: cached.strings,
          };
        }
      }

      setTranslatingLang(true);
      try {
        const res = await fetch("/api/i18n/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ target_language: code, force_refresh: forceRefresh }),
        });
        const data = (await res.json()) as {
          strings?: Partial<UiStringMap>;
          model?: string;
          cached?: boolean;
          partial?: boolean;
          error?: string;
        };

        // Discard stale response if user already triggered a newer language switch
        if (seq !== requestSeqRef.current) {
          return { ok: false, error: "Superseded by a newer language selection." };
        }

        if (!res.ok || !data.strings) {
          const msg =
            data.error ?? "Could not translate the app right now. Please try again.";
          setTranslationError(msg);
          return { ok: false, error: msg };
        }

        const usedModel = data.model ?? "sarvam-105b";
        const complete = hasEnoughTranslatedKeys(code, data.strings);
        if (!complete) {
          const msg = `Sarvam returned an incomplete ${code} translation. Please try again.`;
          setTranslationError(msg);
          return { ok: false, partial: true, model: usedModel, error: msg };
        }

        const pack: CachedPack = { strings: data.strings, model: usedModel, cachedAt: Date.now() };
        setPacksByLang((prev) => ({ ...prev, [code]: pack }));
        setLangState(code);
        persistLangCookie(code);
        if (!data.partial) {
          writeCachedPack(code, pack);
        }
        return {
          ok: true,
          model: usedModel,
          cached: Boolean(data.cached),
          partial: Boolean(data.partial),
          strings: data.strings,
        };
      } catch {
        if (seq !== requestSeqRef.current) {
          return { ok: false, error: "Superseded by a newer language selection." };
        }
        const msg = "Could not reach the server to translate the app.";
        setTranslationError(msg);
        return { ok: false, error: msg };
      } finally {
        if (seq === requestSeqRef.current) {
          setTranslatingLang(false);
        }
      }
    },
    []
  );

  // Hydrate cached or server-translated pack on initial mount for non-builtin cookie language
  useEffect(() => {
    if (isBuiltInUiLang(normalizedInitial)) return;
    let cancelled = false;
    const seq = (requestSeqRef.current += 1);

    const cached = readCachedPack(normalizedInitial);
    if (cached) {
      queueMicrotask(() => {
        if (cancelled || seq !== requestSeqRef.current) return;
        setPacksByLang((prev) => ({ ...prev, [normalizedInitial]: cached }));
        setLangState(normalizedInitial);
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
        if (cancelled || seq !== requestSeqRef.current || !res.ok) return;
        const data = (await res.json()) as {
          strings?: Partial<UiStringMap>;
          model?: string;
          partial?: boolean;
        };
        if (cancelled || seq !== requestSeqRef.current || !data.strings) return;
        if (!hasEnoughTranslatedKeys(normalizedInitial, data.strings)) return;

        const usedModel = data.model ?? "sarvam-105b";
        const pack: CachedPack = {
          strings: data.strings,
          model: usedModel,
          cachedAt: Date.now(),
        };
        setPacksByLang((prev) => ({ ...prev, [normalizedInitial]: pack }));
        setLangState(normalizedInitial);
        if (!data.partial) {
          writeCachedPack(normalizedInitial, pack);
        }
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
      if (isBuiltInUiLang(code)) {
        requestSeqRef.current += 1;
        setTranslatingLang(false);
        setLangState(code);
        setTranslationError(null);
        persistLangCookie(code);
        return;
      }

      const cached = readCachedPack(code);
      if (cached) {
        requestSeqRef.current += 1;
        setTranslatingLang(false);
        setPacksByLang((prev) => ({ ...prev, [code]: cached }));
        setLangState(code);
        setTranslationError(null);
        persistLangCookie(code);
        return;
      }

      // Only flip `lang` once Sarvam returns a valid translated pack so strings never mismatch
      void loadLanguageWithSarvam(code);
    },
    [loadLanguageWithSarvam]
  );

  const translationModel = useMemo(() => {
    if (isBuiltInUiLang(lang)) return "builtin";
    return packsByLang[lang]?.model ?? null;
  }, [lang, packsByLang]);

  const t = useMemo(() => {
    if (isBuiltInUiLang(lang)) {
      return buildI18nCopy(getBuiltInStrings(lang));
    }
    const pack = packsByLang[lang];
    return buildI18nCopy(pack ? pack.strings : EN_STRINGS);
  }, [lang, packsByLang]);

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
