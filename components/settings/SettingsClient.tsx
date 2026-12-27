"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { LogoutButton } from "@/components/auth/LogoutButton";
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
      if (photoFile) {
        formData.append("photo", photoFile);
      }

      const res = await fetch("/api/me", {
        method: "PATCH",
        body: formData,
      });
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
      if (data.profile?.photo_url) {
        setPhotoPreview(data.profile.photo_url);
      }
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
    <div className="space-y-5">
      <h1 className="font-title text-4xl font-extrabold tracking-tight text-green">
        {t.settingsTitle}
      </h1>

      {/* Instant App Label Switcher (English / Hindi) */}
      <div className="pitaara-card flex items-center justify-between gap-3 rounded-3xl px-4 py-3">
        <span className="text-sm font-bold text-ink">{t.appLanguage}</span>
        <div className="flex rounded-full bg-surface-muted p-1">
          <button
            type="button"
            onClick={() => setLang("en")}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              lang === "en" ? "bg-plum text-white" : "text-ink"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLang("hi")}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
              lang === "hi" ? "bg-plum text-white" : "text-ink"
            }`}
          >
            हिंदी
          </button>
        </div>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}
      {success ? <Message tone="success">{success}</Message> : null}

      <form onSubmit={handleSave} className="space-y-4">
        {/* Olive profile card (Listening Preferences removed) */}
        <section className="space-y-3.5 rounded-[30px] bg-olive p-5 text-white shadow-sm">
          <div className="flex items-center gap-3.5">
            <label className="relative cursor-pointer">
              <AvatarCircle name={name} photoUrl={photoPreview} size="lg" />
              <span className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-bold text-olive shadow">
                +
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoPick}
                className="sr-only"
              />
            </label>
            <div className="min-w-0">
              <p className="truncate font-heading text-3xl leading-tight text-white">
                {name}
              </p>
              <p className="truncate text-xs font-semibold text-white/90">
                @{initialProfile.username}
                {email ? ` · ${email}` : ""}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="set-name" className="block text-sm font-bold text-white">
              {t.name}
            </label>
            <input
              id="set-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="set-phone" className="block text-sm font-bold text-white">
                {t.phone}
              </label>
              <input
                id="set-phone"
                type="tel"
                maxLength={25}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91..."
                className="h-11 w-full rounded-xl bg-white px-3 text-sm text-ink"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="set-gender" className="block text-sm font-bold text-white">
                {t.gender}
              </label>
              <select
                id="set-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="h-11 w-full rounded-xl bg-white px-3 text-sm text-ink"
              >
                <option value="">Optional</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="set-language" className="block text-sm font-bold text-white">
              {t.preferredLanguage}
            </label>
            <select
              id="set-language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink"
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

      <div className="space-y-3 pt-1">
        <Link
          href="/saved"
          className="pitaara-card flex min-h-[52px] items-center justify-between rounded-full px-5 text-sm font-bold text-plum"
        >
          <span>{t.savedMoments}</span>
          <span aria-hidden="true">›</span>
        </Link>

        <Link
          href="/?replay=1"
          className="pitaara-card flex min-h-[52px] items-center justify-between rounded-full px-5 text-sm font-bold text-ink"
        >
          <span>Watch opening animation</span>
          <span aria-hidden="true">›</span>
        </Link>

        <LogoutButton />
      </div>
    </div>
  );
}
