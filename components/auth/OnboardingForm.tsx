"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { CameraIcon, GlobeIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { useI18n } from "@/components/I18nProvider";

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

export function OnboardingForm({
  defaultName = "",
  nextPath,
}: {
  defaultName?: string;
  nextPath?: string | null;
}) {
  const router = useRouter();
  const { t, setLang } = useI18n();
  const [name, setName] = useState(defaultName);
  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setPhotoFile(file);
    if (file) {
      setPhotoPreview(URL.createObjectURL(file));
    } else {
      setPhotoPreview(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    const cleanUser = username.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(cleanUser)) {
      setError("Username must be 3–30 lowercase letters, numbers, or underscores.");
      return;
    }

    setSaving(true);

    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("username", cleanUser);
      if (age) formData.append("age", age);
      if (gender) formData.append("gender", gender);
      if (phone) formData.append("phone", phone);
      formData.append("language", language);
      if (photoFile) formData.append("photo", photoFile);

      const response = await fetch("/api/me", {
        method: "PATCH",
        body: formData,
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }

      setLang(language);
      router.push(nextPath ?? "/home");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please check your connection.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5 animate-pitaara-fade-up">
      <div className="space-y-1.5">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-plum">
          Step 1 of 1
        </p>
        <h1 className="font-title text-[2rem] font-extrabold leading-[1.08] tracking-[-0.03em] text-ink">
          {t.aboutYouTitle}
        </h1>
        <p className="text-sm font-medium text-muted">
          Set up your profile so family &amp; friends know it&apos;s you.
        </p>
      </div>

      {error ? <Message tone="error">{error}</Message> : null}

      <div className="pitaara-card space-y-5 rounded-[30px] p-5 sm:p-6">
        {/* Centered Avatar Upload */}
        <div className="flex flex-col items-center gap-2 pt-1">
          <label className="group relative cursor-pointer">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-plum/35 bg-primary-soft/55 text-plum transition group-hover:border-plum group-hover:bg-primary-soft">
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoPreview} alt="Preview" className="h-full w-full object-cover" />
              ) : (
                <CameraIcon className="h-8 w-8" />
              )}
            </div>
            <span className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-plum text-white shadow-md ring-2 ring-white transition group-hover:scale-105">
              <CameraIcon className="h-3.5 w-3.5" />
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoChange}
              className="sr-only"
            />
          </label>
          <span className="text-xs font-bold text-muted">
            {photoPreview ? t.changePhoto : t.addPhotoOptional}
          </span>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="onb-name" className="block text-[13px] font-bold text-ink">
              {t.name}
            </label>
            <input
              id="onb-name"
              type="text"
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Anushka"
              className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="onb-username" className="block text-[13px] font-bold text-ink">
              {t.username}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[15px] font-bold text-subtle">
                @
              </span>
              <input
                id="onb-username"
                type="text"
                required
                minLength={3}
                maxLength={30}
                pattern="[a-z0-9_]{3,30}"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                placeholder="anushka_k"
                className="pitaara-input h-12 w-full rounded-2xl pr-4 pl-8 text-[15px]"
              />
            </div>
            <p className="text-xs font-medium text-subtle">{t.usernameHint}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="onb-age" className="block text-[13px] font-bold text-ink">
                {t.age}
              </label>
              <input
                id="onb-age"
                type="number"
                min={1}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="25"
                className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="onb-gender" className="block text-[13px] font-bold text-ink">
                {t.gender}
              </label>
              <select
                id="onb-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="pitaara-input h-12 w-full rounded-2xl px-3.5 text-[15px]"
              >
                <option value="">Optional</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="onb-phone" className="block text-[13px] font-bold text-ink">
              {t.phone}
            </label>
            <input
              id="onb-phone"
              type="tel"
              maxLength={25}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px]"
            />
            <p className="text-xs font-medium text-subtle">{t.phoneHint}</p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="onb-language"
              className="flex items-center gap-1.5 text-[13px] font-bold text-ink"
            >
              <GlobeIcon className="h-3.5 w-3.5 text-plum" />
              <span>{t.preferredLanguage}</span>
            </label>
            <select
              id="onb-language"
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setLang(e.target.value);
              }}
              className="pitaara-input h-12 w-full rounded-2xl px-4 text-[15px] font-medium"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <BigButton type="submit" disabled={saving} variant="primary">
        {saving ? t.saving : t.saveAndContinue}
      </BigButton>
    </form>
  );
}
