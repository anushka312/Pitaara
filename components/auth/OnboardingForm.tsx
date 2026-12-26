"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BigButton } from "@/components/BigButton";
import { Message } from "@/components/Message";

const LANGUAGE_OPTIONS = [
  { code: "en-IN", label: "English (India)" },
  { code: "hi-IN", label: "Hindi" },
  { code: "bn-IN", label: "Bengali" },
  { code: "gu-IN", label: "Gujarati" },
  { code: "kn-IN", label: "Kannada" },
  { code: "ml-IN", label: "Malayalam" },
  { code: "mr-IN", label: "Marathi" },
  { code: "od-IN", label: "Odia" },
  { code: "pa-IN", label: "Punjabi" },
  { code: "ta-IN", label: "Tamil" },
  { code: "te-IN", label: "Telugu" },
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
  const [name, setName] = useState(defaultName);
  const [username, setUsername] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState("en-IN");
  const [style, setStyle] = useState("warm");
  const [speechPace, setSpeechPace] = useState(1.0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const response = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          username: username.trim().toLowerCase(),
          age: age ? Number(age) : null,
          gender: gender || null,
          phone: phone || null,
          language,
          style,
          speech_pace: speechPace,
        }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not save your profile. Please try again.");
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
    <form onSubmit={handleSubmit} className="pitaara-card space-y-4 rounded-3xl p-6">
      {error ? <Message tone="error">{error}</Message> : null}

      <div className="space-y-1.5">
        <label htmlFor="onb-name" className="block text-sm font-medium text-ink">
          Your name
        </label>
        <input
          id="onb-name"
          type="text"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Anushka"
          className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="onb-username" className="block text-sm font-medium text-ink">
          Username
        </label>
        <input
          id="onb-username"
          type="text"
          required
          minLength={3}
          maxLength={30}
          pattern="[a-z0-9_]{3,30}"
          value={username}
          onChange={(event) => setUsername(event.target.value.toLowerCase())}
          placeholder="anushka_k"
          className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
        />
        <p className="text-xs text-subtle">
          3–30 lowercase letters, numbers, or underscores. Friends use this to add you.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="onb-age" className="block text-sm font-medium text-ink">
            Age <span className="text-subtle">(optional)</span>
          </label>
          <input
            id="onb-age"
            type="number"
            min={1}
            max={120}
            value={age}
            onChange={(event) => setAge(event.target.value)}
            placeholder="25"
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="onb-gender" className="block text-sm font-medium text-ink">
            Gender <span className="text-subtle">(optional)</span>
          </label>
          <input
            id="onb-gender"
            type="text"
            maxLength={40}
            value={gender}
            onChange={(event) => setGender(event.target.value)}
            placeholder="e.g. Woman"
            className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="onb-phone" className="block text-sm font-medium text-ink">
          Phone <span className="text-subtle">(optional)</span>
        </label>
        <input
          id="onb-phone"
          type="tel"
          maxLength={25}
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="+91 98765 43210"
          className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink placeholder:text-subtle"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="onb-language" className="block text-sm font-medium text-ink">
          Preferred language
        </label>
        <select
          id="onb-language"
          value={language}
          onChange={(event) => setLanguage(event.target.value)}
          className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink"
        >
          {LANGUAGE_OPTIONS.map((opt) => (
            <option key={opt.code} value={opt.code}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="onb-style" className="block text-sm font-medium text-ink">
          Listening style
        </label>
        <select
          id="onb-style"
          value={style}
          onChange={(event) => setStyle(event.target.value)}
          className="w-full rounded-2xl border border-line-strong bg-surface px-4 py-3 text-base text-ink"
        >
          {STYLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-sm">
          <label htmlFor="onb-pace" className="font-medium text-ink">
            Speech pace
          </label>
          <span className="font-semibold text-primary">{speechPace.toFixed(1)}×</span>
        </div>
        <input
          id="onb-pace"
          type="range"
          min={0.5}
          max={2.0}
          step={0.1}
          value={speechPace}
          onChange={(event) => setSpeechPace(Number(event.target.value))}
          className="w-full accent-primary"
        />
        <div className="flex justify-between text-xs text-subtle">
          <span>Slower (0.5×)</span>
          <span>Normal (1.0×)</span>
          <span>Faster (2.0×)</span>
        </div>
      </div>

      <BigButton type="submit" disabled={saving}>
        {saving ? "Saving profile..." : "Save and continue"}
      </BigButton>
    </form>
  );
}
