"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ChangeEvent, type FormEvent, useState } from "react";
import { AudioPlayer } from "@/components/AudioPlayer";
import { BigButton } from "@/components/BigButton";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { PlayIcon } from "@/components/Icons";
import { Message } from "@/components/Message";
import { AvatarCircle } from "@/components/PitaaraArt";
import { SectionHeader } from "@/components/SectionHeader";
import { SegmentedToggle } from "@/components/SegmentedToggle";
import { useI18n } from "@/components/I18nProvider";
import { avatarColorClass } from "@/lib/format";
import { UI_LANGUAGES, getUiLanguageMeta } from "@/lib/i18n";
import type { UserProfile } from "@/lib/types";

function normalizeStyleValue(raw: string | null | undefined): "simple" | "casual" {
  const lower = (raw ?? "").trim().toLowerCase();
  if (lower.includes("casual")) return "casual";
  return "simple";
}

function normalizePaceKey(raw: number | null | undefined): "1" | "0.75" | "1.25" {
  const num = Number(raw ?? 1.0);
  if (Number.isFinite(num) && num <= 0.85) return "0.75";
  if (Number.isFinite(num) && num >= 1.15) return "1.25";
  return "1";
}

/**
 * Settings screen matching pitaara-ui_(3).html, wired to real Supabase + Sarvam AI APIs:
 * - Language links to the dedicated 11-language Sarvam translation page (/settings/language)
 * - Message style (Simple | Casual) saves to PATCH /api/me for sarvam-105b / mayura:v1
 * - Speaking speed (Normal | Slow | Fast) saves to PATCH /api/me for bulbul:v4-flash
 * - Voice sample preview synthesizes real Sarvam TTS audio at the selected voice & speed
 * (Voice cloning consent toggle is intentionally skipped because Sarvam AI voice cloning is not available here.)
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
  const [style, setStyle] = useState<"simple" | "casual">(
    normalizeStyleValue(initialProfile.style)
  );
  const [paceKey, setPaceKey] = useState<"1" | "0.75" | "1.25">(
    normalizePaceKey(initialProfile.speech_pace)
  );
  const [savingPref, setSavingPref] = useState(false);

  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleAudio, setSampleAudio] = useState<{
    url: string;
    speaker: string;
    pace: number;
    text: string;
  } | null>(null);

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

  async function savePreference(payload: { style?: "simple" | "casual"; speech_pace?: number }) {
    setSavingPref(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? t.errorGeneric);
        return;
      }
      setSuccess(t.profileSaved);
      router.refresh();
    } catch {
      setError(t.errorGeneric);
    } finally {
      setSavingPref(false);
    }
  }

  async function handleStyleChange(next: "simple" | "casual") {
    setStyle(next);
    setSampleAudio(null);
    await savePreference({ style: next });
  }

  async function handlePaceChange(next: "1" | "0.75" | "1.25") {
    setPaceKey(next);
    setSampleAudio(null);
    await savePreference({ speech_pace: Number(next) });
  }

  async function handlePlaySample() {
    setSampleLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/voice/sample", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language,
          gender: gender || undefined,
          pace: Number(paceKey),
          style,
        }),
      });
      const data = (await res.json()) as {
        audio_data_url?: string;
        speaker?: string;
        pace?: number;
        text?: string;
        error?: string;
      };
      if (!res.ok || !data.audio_data_url) {
        setError(data.error ?? "Could not play voice sample right now.");
        return;
      }
      setSampleAudio({
        url: data.audio_data_url,
        speaker: data.speaker ?? "bulbul:v4-flash",
        pace: Number(data.pace ?? paceKey),
        text: data.text ?? "",
      });
    } catch {
      setError("Could not reach the server to generate a voice sample.");
    } finally {
      setSampleLoading(false);
    }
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
      formData.append("style", style);
      formData.append("speech_pace", paceKey);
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
      setSampleAudio(null);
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
                Voice
                <select
                  value={gender}
                  onChange={(e) => {
                    setGender(e.target.value);
                    setSampleAudio(null);
                  }}
                  className="pitaara-input h-[50px] px-3"
                >
                  <option value="">Default</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[#1F1A1D]">
              {t.preferredLanguage}
              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setSampleAudio(null);
                }}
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

      {/* Message style -> sarvam-105b / mayura:v1 */}
      <div className="flex flex-col gap-[6px]">
        <SectionHeader title="Message style" />
        <SegmentedToggle
          ariaLabel="Message style"
          value={style}
          onChange={(next) => {
            if (!savingPref) void handleStyleChange(next);
          }}
          options={[
            { value: "simple", label: "Simple" },
            { value: "casual", label: "Casual" },
          ]}
        />
      </div>

      {/* Speaking speed -> bulbul:v4-flash pace */}
      <div className="flex flex-col gap-[6px]">
        <SectionHeader title="Speaking speed" />
        <SegmentedToggle
          ariaLabel="Speaking speed"
          value={paceKey}
          onChange={(next) => {
            if (!savingPref) void handlePaceChange(next);
          }}
          options={[
            { value: "1", label: "Normal" },
            { value: "0.75", label: "Slow" },
            { value: "1.25", label: "Fast" },
          ]}
        />
      </div>

      {/* Live Sarvam voice sample preview */}
      <div className="pitaara-card flex flex-col gap-3 p-[14px]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1 leading-[1.4]">
            <div className="font-semibold text-[#1F1A1D]">Hear your voice</div>
            <div className="text-[13px] text-[#554D52]">
              {sampleAudio
                ? `${sampleAudio.speaker} · ${sampleAudio.pace}×`
                : `Preview in ${getUiLanguageMeta(language).englishName} at ${Number(paceKey)}×`}
            </div>
          </div>
          <button
            type="button"
            disabled={sampleLoading}
            onClick={() => void handlePlaySample()}
            className="inline-flex h-[42px] shrink-0 cursor-pointer items-center gap-2 rounded-[12px] border border-[#F1E6D6] bg-[#FFEBD9] px-3.5 text-[13px] font-bold text-[#B8430A] disabled:opacity-55"
          >
            <PlayIcon className="h-3.5 w-3.5" />
            {sampleLoading ? "Loading…" : sampleAudio ? "Regenerate" : "Play sample"}
          </button>
        </div>
        {sampleAudio ? (
          <div className="space-y-2 border-t border-[#F1E6D6] pt-3">
            <AudioPlayer
              src={sampleAudio.url}
              variant="waveform"
              tone="primary"
              label="Voice sample"
            />
            {sampleAudio.text ? (
              <p className="m-0 text-[12px] leading-relaxed text-[#554D52]">
                “{sampleAudio.text}”
              </p>
            ) : null}
          </div>
        ) : null}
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
