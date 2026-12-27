"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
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

const STYLE_OPTIONS = [
  { value: "warm", label: "Warm & friendly" },
  { value: "simple", label: "Simple & clear" },
  { value: "respectful", label: "Respectful" },
  { value: "casual", label: "Casual" },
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
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState(defaultName);
  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [style, setStyle] = useState("warm");
  const [speechPace, setSpeechPace] = useState(1.0);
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

  function goToStep2() {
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
    setLang(language);
    setStep(2);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("username", username.trim().toLowerCase());
      if (age) formData.append("age", age);
      if (gender) formData.append("gender", gender);
      if (phone) formData.append("phone", phone);
      formData.append("language", language);
      formData.append("style", style);
      formData.append("speech_pace", String(speechPace));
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
    <form onSubmit={handleSubmit} className="space-y-5">
      {error ? <Message tone="error">{error}</Message> : null}

      {/* Progress dots */}
      <div className="flex justify-center gap-2" aria-hidden="true">
        <span className={`h-2.5 w-8 rounded-full transition ${step === 1 ? "bg-olive" : "bg-line-strong"}`} />
        <span className={`h-2.5 w-8 rounded-full transition ${step === 2 ? "bg-coral" : "bg-line-strong"}`} />
      </div>

      {step === 1 ? (
        /* Step 1: Olive card matching 02 · Lid Lifts · 0.3–0.55s-4.png */
        <div className="rounded-[34px] bg-olive px-6 py-7 text-white shadow-[0_14px_28px_-12px_rgba(61,122,44,0.35)]">
          <h2 className="mb-5 font-heading text-3xl leading-tight text-white">
            {t.aboutYouTitle}
          </h2>

          <div className="space-y-3.5">
            <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-white/15 p-2.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-olive">
                {photoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoPreview} alt="Preview" className="h-full w-full object-cover" />
                ) : (
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c1.5-4 5-6 8-6s6.5 2 8 6" />
                  </svg>
                )}
              </div>
              <span className="text-sm font-semibold text-white">
                {photoPreview ? t.changePhoto : t.addPhotoOptional}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoChange}
                className="sr-only"
              />
            </label>

            <div className="space-y-1">
              <label htmlFor="onb-name" className="block text-sm font-bold text-white">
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
                className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink placeholder:text-subtle"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="onb-username" className="block text-sm font-bold text-white">
                {t.username}
              </label>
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
                className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink placeholder:text-subtle"
              />
              <p className="text-xs text-white/90">{t.usernameHint}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="onb-age" className="block text-sm font-bold text-white">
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
                  className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink placeholder:text-subtle"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="onb-gender" className="block text-sm font-bold text-white">
                  {t.gender}
                </label>
                <select
                  id="onb-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="h-11 w-full rounded-xl bg-white px-3 text-base text-ink"
                >
                  <option value="">Optional</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="onb-phone" className="block text-sm font-bold text-white">
                {t.phone}
              </label>
              <input
                id="onb-phone"
                type="tel"
                maxLength={25}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink placeholder:text-subtle"
              />
              <p className="text-xs text-white/90">{t.phoneHint}</p>
            </div>

            <div className="space-y-1">
              <label htmlFor="onb-language" className="block text-sm font-bold text-white">
                {t.preferredLanguage}
              </label>
              <select
                id="onb-language"
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setLang(e.target.value);
                }}
                className="h-11 w-full rounded-xl bg-white px-3.5 text-base text-ink"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-6">
            <BigButton onClick={goToStep2} variant="primary">
              {t.next} ›
            </BigButton>
          </div>
        </div>
      ) : (
        /* Step 2: Coral card matching 02 · Lid Lifts · 0.3–0.55s-5.png */
        <div className="rounded-[34px] bg-coral px-6 py-8 text-white shadow-[0_14px_28px_-12px_rgba(255,108,101,0.4)]">
          <h2 className="mb-6 font-heading text-3xl leading-tight text-white">
            {t.listeningTitle}
          </h2>

          <div className="space-y-6">
            <div className="space-y-1.5">
              <label htmlFor="onb-style" className="block text-base font-bold text-white">
                {t.voiceStyle}
              </label>
              <select
                id="onb-style"
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="h-12 w-full rounded-xl bg-white px-4 text-center text-base font-bold text-ink"
              >
                {STYLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="onb-pace" className="text-base font-bold text-white">
                  {t.speechSpeed}
                </label>
                <span className="rounded-full bg-white/25 px-3 py-0.5 text-sm font-bold text-white">
                  {speechPace.toFixed(1)}×
                </span>
              </div>
              <input
                id="onb-pace"
                type="range"
                min={0.5}
                max={2.0}
                step={0.1}
                value={speechPace}
                onChange={(e) => setSpeechPace(Number(e.target.value))}
                className="h-2.5 w-full cursor-pointer appearance-none rounded-full bg-white accent-[#24249C]"
              />
              <div className="flex justify-between text-xs font-bold text-white">
                <span>{t.slow} (0.5×)</span>
                <span>{t.medium} (1.0×)</span>
                <span>{t.fast} (2.0×)</span>
              </div>
            </div>
          </div>

          <div className="mt-8 space-y-3">
            <BigButton type="submit" disabled={saving} variant="primary">
              {saving ? t.saving : t.saveAndContinue}
            </BigButton>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="flex min-h-[44px] w-full items-center justify-center rounded-full bg-white/20 text-sm font-bold text-white hover:bg-white/30"
            >
              ‹ {t.back}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
