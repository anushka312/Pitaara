"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useEffect, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { ChevronLeftIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { useI18n } from "@/components/I18nProvider";
import { UI_LANGUAGES } from "@/lib/i18n";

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
  const [style, setStyle] = useState<"simple" | "casual">("simple");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [warning, setWarning] = useState<string | null>(null);
  const [usernameCheck, setUsernameCheck] = useState<{
    username: string;
    status: "checking" | "available" | "taken" | "invalid";
    message?: string;
  } | null>(null);

  const normalizedUsername = username.trim().toLowerCase().replace(/^@/, "");

  useEffect(() => {
    if (!normalizedUsername || normalizedUsername.length < 3) {
      return;
    }
    if (!/^[a-z0-9_]{3,30}$/.test(normalizedUsername)) {
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setUsernameCheck({ username: normalizedUsername, status: "checking" });
      try {
        const res = await fetch(
          `/api/users/check-username?username=${encodeURIComponent(normalizedUsername)}`
        );
        const data = (await res.json()) as {
          available?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setUsernameCheck(null);
          return;
        }
        if (data.available) {
          setUsernameCheck({
            username: normalizedUsername,
            status: "available",
            message: `@${normalizedUsername} is available`,
          });
        } else {
          setUsernameCheck({
            username: normalizedUsername,
            status: "taken",
            message: data.error ?? `@${normalizedUsername} is already taken`,
          });
        }
      } catch {
        if (!cancelled) setUsernameCheck(null);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [normalizedUsername]);

  const activeUsernameCheck =
    usernameCheck && usernameCheck.username === normalizedUsername
      ? usernameCheck
      : normalizedUsername.length > 0 && !/^[a-z0-9_]{3,30}$/.test(normalizedUsername)
      ? {
          username: normalizedUsername,
          status: "invalid" as const,
          message: "Use 3–30 lowercase letters, numbers, or underscores.",
        }
      : null;

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setPhotoFile(null);
      setPhotoPreview(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile photo must be under 5 MB.");
      e.target.value = "";
      return;
    }
    setError(null);
    setWarning(null);
    setPhotoFile(file);
    setPhotoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setWarning(null);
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
      formData.append("style", style);
      if (phone) formData.append("phone", phone);
      formData.append("language", language);
      if (photoFile) formData.append("photo", photoFile);

      const response = await fetch("/api/me", { method: "PATCH", body: formData });
      const data = (await response.json()) as {
        error?: string;
        warning?: string | null;
      };
      if (!response.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setLang(language);
      if (data.warning) {
        setWarning(data.warning);
        return;
      }
      router.push(nextPath ?? "/home");
      router.refresh();
    } catch {
      setError("Could not reach the server. Please check your connection.");
    } finally {
      setSaving(false);
    }
  }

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
        {warning ? <Message tone="info">{warning}</Message> : null}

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
            onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/^@/, ""))}
            placeholder="anushka"
            autoCapitalize="none"
            autoCorrect="off"
            className="pitaara-input h-[50px] px-[14px]"
          />
          {activeUsernameCheck ? (
            <span
              className={`text-[12px] font-medium ${
                activeUsernameCheck.status === "available"
                  ? "text-[#2F6B1F]"
                  : activeUsernameCheck.status === "checking"
                  ? "text-[#554D52]"
                  : "text-[#8C1C30]"
              }`}
            >
              {activeUsernameCheck.status === "checking"
                ? "Checking availability…"
                : activeUsernameCheck.message}
            </span>
          ) : null}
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
          <SectionHeader title={t.preferredLanguage} />
          <select
            aria-label={t.preferredLanguage}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="pitaara-input h-[50px] px-[14px] text-[15px]"
          >
            {UI_LANGUAGES.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.nativeName} · {opt.englishName}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-[6px]">
          <SectionHeader title="Message style" />
          <SegmentedToggle
            ariaLabel="Message style"
            value={style}
            onChange={setStyle}
            options={[
              { value: "simple", label: "Simple" },
              { value: "casual", label: "Casual" },
            ]}
          />
        </div>

        <div className="flex flex-col gap-[6px]">
          <SectionHeader title="Voice" />
          <SegmentedToggle
            ariaLabel="Voice"
            value={gender}
            onChange={setGender}
            options={[
              { value: "Female", label: "Female" },
              { value: "Male", label: "Male" },
            ]}
          />
        </div>
      </main>

      <div className="flex flex-none flex-col gap-[10px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <BigButton
          type="submit"
          disabled={
            saving ||
            activeUsernameCheck?.status === "taken" ||
            activeUsernameCheck?.status === "invalid" ||
            activeUsernameCheck?.status === "checking"
          }
          variant="primary"
        >
          {saving ? t.saving : warning ? "Retry photo upload" : "Continue"}
        </BigButton>
        {warning ? (
          <BigButton
            type="button"
            variant="secondary"
            onClick={() => {
              router.push(nextPath ?? "/home");
              router.refresh();
            }}
          >
            Continue to Home
          </BigButton>
        ) : null}
      </div>
    </form>
  );
}
