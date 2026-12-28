"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { LogoutButton } from "@/components/auth/LogoutButton";
import {
  BookmarkIcon,
  CameraIcon,
  ChevronRightIcon,
  PlayIcon,
} from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import type { UserProfile } from "@/lib/types";

const LANGUAGE_OPTIONS = [
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "Hindi · हिंदी" },
  { code: "bn-IN", label: "Bengali · বাংলা" },
  { code: "gu-IN", label: "Gujarati · ગુજરાતી" },
  { code: "kn-IN", label: "Kannada · ಕನ್ನಡ" },
  { code: "ml-IN", label: "Malayalam · മലയാളം" },
  { code: "mr-IN", label: "Marathi · मराठी" },
  { code: "od-IN", label: "Odia · ଓଡ଼ିଆ" },
  { code: "pa-IN", label: "Punjabi · ਪੰਜਾਬੀ" },
  { code: "ta-IN", label: "Tamil · தமிழ்" },
  { code: "te-IN", label: "Telugu · తెలుగు" },
];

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
  const { t, lang, setLang } = useI18n();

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
      setLang(language);
      setSuccess(data.warning ?? t.profileSaved);
      router.refresh();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 animate-pitaara-slide-in">
      <header className="pt-1">
        <h1 className="font-title text-[26px] font-bold leading-tight tracking-[-0.025em] text-ink">
          {t.settingsTitle}
        </h1>
      </header>

      <div className="pitaara-card flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm font-bold text-ink">{t.appLanguage}</span>
        <div className="grid grid-cols-2 gap-1 rounded-[12px] bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => setLang("en")}
            className={`cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-bold transition-colors ${
              lang === "en" ? "bg-surface text-ink" : "text-muted"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang("hi")}
            className={`cursor-pointer rounded-[9px] px-3.5 py-1.5 text-xs font-bold transition-colors ${
              lang === "hi" ? "bg-surface text-ink" : "text-muted"
            }`}
          >
            हिंदी
          </button>
        </div>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      <form onSubmit={handleSave} className="space-y-4">
        <section className="pitaara-card space-y-4 p-5">
          <div className="flex items-center gap-4 border-b border-line pb-4">
            <label className="relative cursor-pointer">
              <AvatarCircle name={name} photoUrl={photoPreview} size="lg" />
              <span className="absolute -right-0.5 -bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-plum text-white">
                <CameraIcon className="h-3 w-3" />
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoPick}
                className="sr-only"
              />
            </label>
            <div className="min-w-0">
              <p className="truncate font-title text-lg font-bold leading-tight text-ink">
                {name}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted">
                @{initialProfile.username}
                {email ? ` · ${email}` : ""}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-name" className="block text-[13px] font-bold text-ink">
              {t.name}
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="pitaara-input h-12 w-full px-4 text-[15px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="set-phone" className="block text-[13px] font-bold text-ink">
                {t.phone}
              </label>
              <input
                id="set-phone"
                type="tel"
                maxLength={25}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91..."
                className="pitaara-input h-11 w-full px-3.5 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="set-gender" className="block text-[13px] font-bold text-ink">
                {t.gender}
              </label>
              <select
                id="set-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="pitaara-input h-11 w-full px-3 text-sm"
              >
                <option value="">Optional</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="set-language" className="block text-[13px] font-bold text-ink">
              {t.preferredLanguage}
            </label>
            <select
              id="set-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="pitaara-input h-12 w-full px-4 text-[15px]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        <BigButton type="submit" disabled={saving} variant="primary">
          {saving ? t.saving : t.saveAndContinue}
        </BigButton>
      </form>

      <div className="pitaara-card divide-y divide-line overflow-hidden">
        <Link
          href="/saved"
          className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-ink hover:bg-bg"
        >
          <span className="flex items-center gap-3">
            <BookmarkIcon filled className="h-4 w-4 text-marigold" />
            <span>{t.savedMoments}</span>
          </span>
          <ChevronRightIcon className="h-4 w-4 text-subtle" />
        </Link>

        <Link
          href="/?replay=1"
          className="flex min-h-[54px] items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-ink hover:bg-bg"
        >
          <span className="flex items-center gap-3">
            <PlayIcon className="h-4 w-4 text-plum" />
            <span>Watch opening animation</span>
          </span>
          <ChevronRightIcon className="h-4 w-4 text-subtle" />
        </Link>
      </div>

      <LogoutButton />
    </div>
  );
}
