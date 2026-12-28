"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { useI18n } from "@/components/I18nProvider";

const LANGUAGE_OPTIONS = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी (Hindi)" },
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

/**
 * Exact Onboarding / Your profile screen from pitaara-ui_(1).html:
 * 88px circular photo slot, Name, Username, 2-col Age + Phone, Language & Gender toggles, Continue button.
 */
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
  const [gender, setGender] = useState("Female");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setPhotoFile(file);
    if (file) setPhotoPreview(URL.createObjectURL(file));
    else setPhotoPreview(null);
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

      const response = await fetch("/api/me", { method: "PATCH", body: formData });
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

  const quickLang = language === "hi-IN" ? "hi-IN" : "en-IN";

  return (
    <form onSubmit={handleSubmit} className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/login"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          Your profile
        </h1>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[12px] pt-1 pb-4">
        {error ? <Message tone="error">{error}</Message> : null}

        <div className="flex justify-center">
          <label className="flex h-[88px] w-[88px] flex-none cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[#E7DFD6] text-center text-[13px] font-medium text-[#554D52]">
            {photoPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoPreview} alt="Preview" className="h-full w-full object-cover" />
            ) : (
              "Add photo"
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={handlePhotoChange}
              className="sr-only"
            />
          </label>
        </div>

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
          {t.name}
          <input
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Anushka"
            className="pitaara-input h-[50px] px-[14px]"
          />
        </label>

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
          {t.username}
          <input
            type="text"
            required
            minLength={3}
            maxLength={30}
            pattern="[a-z0-9_]{3,30}"
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="anushka"
            className="pitaara-input h-[50px] px-[14px]"
          />
        </label>

        <div className="grid grid-cols-2 gap-[10px]">
          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Age (optional)
            <input
              type="number"
              min={1}
              max={120}
              value={age}
              onChange={(e) => setAge(e.target.value)}
              placeholder=""
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>

          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
            Phone
            <input
              type="tel"
              maxLength={25}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder=""
              className="pitaara-input h-[50px] px-[14px]"
            />
          </label>
        </div>

        <div className="flex flex-col gap-[6px]">
          <SectionHeader title="Language" />
          <SegmentedToggle
            ariaLabel="Preferred language"
            value={quickLang}
            onChange={(next) => {
              setLanguage(next);
              setLang(next);
            }}
            options={[
              { value: "en-IN", label: "English" },
              { value: "hi-IN", label: "हिन्दी" },
            ]}
          />
          <select
            aria-label="More languages"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setLang(e.target.value);
            }}
            className="pitaara-input h-[46px] px-3.5 text-[14px]"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-[6px]">
          <SectionHeader title="Gender" />
          <SegmentedToggle
            ariaLabel="Gender"
            value={gender}
            onChange={setGender}
            options={[
              { value: "Female", label: "Female" },
              { value: "Male", label: "Male" },
              { value: "Other", label: "Other" },
            ]}
          />
        </div>
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton type="submit" disabled={saving} variant="primary">
          {saving ? t.saving : "Continue"}
        </BigButton>
      </div>
    </form>
  );
}
