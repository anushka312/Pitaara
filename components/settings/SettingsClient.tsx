"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { SectionHeader } from "@/components/SectionHeader";
import { useI18n } from "@/components/I18nProvider";
import { avatarColorClass } from "@/lib/format";
import { UI_LANGUAGES, getUiLanguageMeta } from "@/lib/i18n";
import type { UserProfile } from "@/lib/types";

/**
 * Exact Settings screen from pitaara-ui_(1).html, upgraded so Language opens
 * the dedicated 11-language Sarvam translation page (/settings/language).
 */
export function SettingsClient({
  email,
  initialProfile,
  initialPhotoUrl,
}: {
  email: string | null;
  initialProfile: UserProfile;
  initialPhotoUrl: string | null;
}) {
  const router = useRouter();
  const { t, lang, translatingLang, loadLanguageWithSarvam } = useI18n();

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(initialProfile.name);
  const [phone, setPhone] = useState(initialProfile.phone ?? "");
  const [gender, setGender] = useState(initialProfile.gender ?? "");
  const [language, setLanguage] = useState(initialProfile.language || "en-IN");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(initialPhotoUrl);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function handlePhotoPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Photo must be under 5 MB.");
      return;
    }
    setError(null);
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("phone", phone.trim());
      formData.append("gender", gender);
      formData.append("language", language);
      if (photoFile) formData.append("photo", photoFile);

      const res = await fetch("/api/me", { method: "PATCH", body: formData });
      const data = (await res.json()) as {
        error?: string;
        warning?: string | null;
        profile?: { photo_url?: string | null };
      };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setPhotoFile(null);
      if (data.profile?.photo_url) setPhotoPreview(data.profile.photo_url);

      const trResult = await loadLanguageWithSarvam(language);
      setEditing(false);
      if (!trResult.ok && trResult.error) {
        setError(trResult.error);
      } else {
        setSuccess(data.warning ?? t.profileSaved);
      }
      router.refresh();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSaving(false);
    }
  }

  const activeLangMeta = getUiLanguageMeta(
    lang === "en-IN" && initialProfile.language && initialProfile.language !== "en-IN"
      ? initialProfile.language
      : lang
  );

  return (
    <div className="flex flex-col gap-[14px]">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <h1 className="m-0 flex-1 text-[26px] font-extrabold text-[#1F1A1D]">
          {t.settingsTitle}
        </h1>
      </header>

      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      {/* Profile card row */}
      <div className="pitaara-card overflow-hidden">
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="flex min-h-[68px] w-full cursor-pointer items-center gap-3 border-0 bg-white px-[14px] text-left"
        >
          <AvatarCircle name={name} photoUrl={photoPreview} />
          <div className="min-w-0 flex-1 leading-[1.45]">
            <div className="truncate font-semibold text-[#1F1A1D]">{name}</div>
            <div className="truncate text-[13px] text-[#554D52]">
              {t.editProfileSubtitle}
            </div>
          </div>
          <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
            {editing ? "▾" : "›"}
          </span>
        </button>

        {editing ? (
          <form
            onSubmit={handleSave}
            className="flex flex-col gap-3 border-t border-[#F1E6D6] p-[14px]"
          >
            <div className="flex items-center gap-3">
              <label className="cursor-pointer rounded-[10px] border border-[#F1E6D6] bg-[#FFEBD9] px-3 py-2 text-[13px] font-semibold text-[#B8430A]">
                {t.changePhoto}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoPick}
                  className="sr-only"
                />
              </label>
              <span className="truncate text-[12px] text-[#554D52]">
                @{initialProfile.username}
                {email ? ` · ${email}` : ""}
              </span>
            </div>

            <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
              {t.name}
              <input
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="pitaara-input h-[50px] px-[14px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-[10px]">
              <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
                {t.phone}
                <input
                  type="tel"
                  maxLength={25}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91…"
                  className="pitaara-input h-[50px] px-[14px]"
                />
              </label>

              <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
                {t.gender}
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="pitaara-input h-[50px] px-3"
                >
                  <option value="">Optional</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
              {t.preferredLanguage}
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="pitaara-input h-[50px] px-3"
              >
                {UI_LANGUAGES.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeName} · {opt.englishName}
                  </option>
                ))}
              </select>
            </label>

            <BigButton type="submit" disabled={saving || translatingLang}>
              {translatingLang ? t.translating : saving ? t.saving : t.saveChanges}
            </BigButton>
          </form>
        ) : null}
      </div>

      {/* Language selector link -> dedicated 11-language Sarvam page */}
      <div className="flex flex-col gap-[6px]">
        <SectionHeader title={t.appLanguage} />
        <div className="pitaara-card overflow-hidden">
          <Link
            href="/settings/language"
            className="flex min-h-[68px] items-center gap-3 px-[14px]"
          >
            <span
              className={`flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full text-[18px] font-bold ${avatarColorClass(
                activeLangMeta.code
              )}`}
              aria-hidden="true"
            >
              {activeLangMeta.glyph}
            </span>
            <div className="min-w-0 flex-1 leading-[1.45]">
              <div className="truncate font-semibold text-[#1F1A1D]">
                {activeLangMeta.nativeName} · {activeLangMeta.englishName}
              </div>
              <div className="truncate text-[13px] text-[#554D52]">
                {t.languageSubtitle}
              </div>
            </div>
            <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
              ›
            </span>
          </Link>
        </div>
      </div>

      {/* Grouped card */}
      <div className="pitaara-card overflow-hidden">
        <Link
          href="/saved"
          className="flex min-h-[68px] items-center gap-3 px-[14px]"
        >
          <div className="flex-1 leading-[1.45]">
            <div className="font-semibold text-[#1F1A1D]">{t.savedMoments}</div>
            <div className="text-[13px] text-[#554D52]">{t.everythingYouKept}</div>
          </div>
          <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
            ›
          </span>
        </Link>

        <Link
          href="/states"
          className="flex min-h-[68px] items-center gap-3 border-t border-[#F1E6D6] px-[14px]"
        >
          <div className="flex-1 leading-[1.45]">
            <div className="font-semibold text-[#1F1A1D]">{t.appStates}</div>
            <div className="text-[13px] text-[#554D52]">
              {t.appStatesSubtitle}
            </div>
          </div>
          <span aria-hidden="true" className="text-[20px] text-[#9A9195]">
            ›
          </span>
        </Link>

        <LogoutButton asRow />
      </div>
    </div>
  );
}
