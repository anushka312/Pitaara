"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { useI18n } from "@/components/I18nProvider";
import { CheckIcon, ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { avatarColorClass } from "@/lib/format";
import {
  UI_LANGUAGES,
  buildI18nCopy,
  getUiLanguageMeta,
  isBuiltInUiLang,
  normalizeUiLang,
  type UiLang,
} from "@/lib/i18n";

/**
 * Full 11-language selector page linked from Settings (/settings/language).
 * Translates the entire app UI using Sarvam AI (chunked sarvam-105b with mayura:v1 fallback)
 * and persists the user's preferred language via PATCH /api/me.
 */
export function LanguageClient({
  initialProfileLanguage,
}: {
  initialProfileLanguage: string | null | undefined;
}) {
  const router = useRouter();
  const { lang, t, translatingLang, loadLanguageWithSarvam } = useI18n();
  const [selected, setSelected] = useState<UiLang>(() =>
    normalizeUiLang(initialProfileLanguage || lang)
  );
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const filteredLanguages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return UI_LANGUAGES;
    return UI_LANGUAGES.filter(
      (item) =>
        item.englishName.toLowerCase().includes(q) ||
        item.nativeName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [query]);

  async function saveAndTranslate(forceRefresh = false) {
    setError(null);
    setSuccess(null);
    setSaving(true);

    const meta = getUiLanguageMeta(selected);

    try {
      // 1. Translate app UI labels via Sarvam first so state stays consistent if Sarvam errors
      const result = await loadLanguageWithSarvam(selected, { forceRefresh });

      // 2. Persist user's preferred translation/voice language on Supabase profile
      const profileRes = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: selected }),
      });

      const profileData = (await profileRes.json()) as { error?: string };
      if (!profileRes.ok) {
        setError(profileData.error ?? t.errorGeneric);
        return;
      }

      if (!result.ok) {
        setError(
          result.error
            ? `${result.error} (Your profile language for voice & messages was saved as ${meta.englishName}.)`
            : `Saved ${meta.englishName} for voice & messages, but could not translate app labels right now.`
        );
        return;
      }

      // Build confirmation text from the NEWLY loaded copy instead of the stale `t` closure
      const freshCopy = buildI18nCopy(result.strings);
      const sourceNote =
        result.model === "builtin"
          ? freshCopy.builtInLabel
          : `${freshCopy.sarvamTranslatedLabel} (${result.model ?? "sarvam-105b"})`;

      setSuccess(`${meta.nativeName} · ${meta.englishName} — ${sourceNote}`);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const busy = saving || translatingLang;
  const selectedMeta = getUiLanguageMeta(selected);
  const canForceRefresh = !isBuiltInUiLang(selected) && selected === lang;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/settings"
          aria-label={t.back}
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          {t.chooseLanguageTitle}
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[14px] pt-1 pb-4">
        <p className="m-0 text-[14px] leading-[1.5] text-[#554D52]">
          {t.chooseLanguageSubtitle}
        </p>

        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search 11 languages…"
          aria-label="Search languages"
          className="pitaara-input h-[50px] px-[14px]"
        />

        {busy ? (
          <Message tone="info">
            <span className="inline-flex items-center gap-2.5">
              <span
                className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#B8430A]/30 border-t-[#B8430A]"
                aria-hidden="true"
              />
              <span>{t.translatingApp(selectedMeta.nativeName)}</span>
            </span>
          </Message>
        ) : null}

        {error ? <Message tone="error">{error}</Message> : null}
        {success ? <Message tone="success">{success}</Message> : null}

        <div className="pitaara-card overflow-hidden">
          {filteredLanguages.length === 0 ? (
            <div className="px-[14px] py-8 text-center text-[14px] text-[#554D52]">
              {t.noMatches}
            </div>
          ) : (
            filteredLanguages.map((item, idx) => {
              const isSelected = selected === item.code;
              const isBuiltIn = isBuiltInUiLang(item.code);
              return (
                <button
                  key={item.code}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={busy}
                  onClick={() => {
                    setSelected(item.code);
                    setError(null);
                    setSuccess(null);
                  }}
                  className={`flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-0 px-[14px] text-left transition-colors disabled:opacity-65 ${
                    idx > 0 ? "border-t border-[#F1E6D6]" : ""
                  } ${isSelected ? "bg-[#FFF3C9]/55" : "bg-white"}`}
                >
                  <span
                    className={`flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full text-[18px] font-bold ${avatarColorClass(
                      item.code
                    )}`}
                    aria-hidden="true"
                  >
                    {item.glyph}
                  </span>

                  <div className="min-w-0 flex-1 leading-[1.4]">
                    <div className="truncate text-[15px] font-semibold text-[#1F1A1D]">
                      {item.nativeName}
                    </div>
                    <div className="truncate text-[13px] text-[#554D52]">
                      {item.englishName} ·{" "}
                      {isBuiltIn ? t.builtInLabel : "Sarvam AI"}
                    </div>
                  </div>

                  <span
                    className={`flex h-[24px] w-[24px] flex-none items-center justify-center rounded-full border-2 ${
                      isSelected
                        ? "border-[#B8430A] bg-[#B8430A] text-white"
                        : "border-[#F3D9C4] bg-white"
                    }`}
                  >
                    {isSelected ? <CheckIcon className="h-3.5 w-3.5" /> : null}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-2 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton
          variant="primary"
          disabled={busy}
          onClick={() => void saveAndTranslate(false)}
        >
          {busy ? t.saving : `${t.saveLanguage} (${selectedMeta.nativeName})`}
        </BigButton>

        {canForceRefresh ? (
          <BigButton
            variant="ghost"
            disabled={busy}
            onClick={() => void saveAndTranslate(true)}
            className="text-[#B8430A]"
          >
            Refresh translation
          </BigButton>
        ) : null}
      </div>
    </div>
  );
}
