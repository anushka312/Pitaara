"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AvatarCircle } from "@/components/PitaaraArt";
import { useI18n } from "@/components/I18nProvider";
import { languageLabel, sanitizeTelHref } from "@/lib/format";

export interface ProfileSheetData {
  id: string;
  username: string;
  name: string;
  language: string;
  phone: string | null;
  photo_url: string | null;
  is_self: boolean;
  direct_circle_id: string | null;
  common_groups: Array<{ id: string; name: string; type: string }>;
  saved_count: number;
}

/**
 * Exact Profile sheet design from pitaara-ui_(3).html:
 * - Warm cream bottom sheet (#FFF9EE, top radius 28px) over rgba(31,26,29,0.5) backdrop
 * - 44px circular close button (top right)
 * - 96px circular avatar (photo or initial)
 * - Display name (.d 26px) + @username · Reads in <Language>
 * - Side-by-side Message (#B8430A) & Call (#E6F2D5 / #2F6B1F) buttons
 * - White "Group in common" card
 * - White "See saved moments" button
 */
export function ProfileCardContent({
  profile,
  onClose,
  showCloseButton = true,
  closeButtonRef,
}: {
  profile: ProfileSheetData;
  onClose?: () => void;
  showCloseButton?: boolean;
  closeButtonRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  const router = useRouter();
  const { t, lang } = useI18n();
  const [messaging, setMessaging] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const telHref = sanitizeTelHref(profile.phone);

  async function handleMessage() {
    setActionError(null);
    if (profile.direct_circle_id) {
      onClose?.();
      router.push(`/chat/${profile.direct_circle_id}`);
      return;
    }
    setMessaging(true);
    try {
      const res = await fetch("/api/circles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "direct", username: profile.username }),
      });
      const data = (await res.json()) as {
        circle?: { id: string };
        error?: string;
      };
      if (!res.ok || !data.circle?.id) {
        setActionError(data.error ?? t.errorGeneric);
        return;
      }
      onClose?.();
      router.push(`/chat/${data.circle.id}`);
      router.refresh();
    } catch {
      setActionError("Could not reach the server. Please try again.");
    } finally {
      setMessaging(false);
    }
  }

  return (
    <div className="relative box-border flex w-full flex-col gap-3 rounded-t-[28px] bg-[#FFF9EE] px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center text-[#1F1A1D]">
      {showCloseButton && onClose ? (
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Close profile"
          className="absolute top-[14px] right-[14px] flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[20px] leading-none text-[#1F1A1D]"
        >
          ×
        </button>
      ) : null}

      <div className="mx-auto mt-2">
        <AvatarCircle
          name={profile.name}
          photoUrl={profile.photo_url}
          size="xl"
          className="!text-[38px]"
        />
      </div>

      <div>
        <div className="d text-[26px] font-extrabold leading-tight text-[#1F1A1D]">
          {profile.name}
        </div>
        <div className="mt-0.5 text-[15px] text-[#6B6367]">
          @{profile.username} · {t.readsIn(languageLabel(profile.language, lang))}
        </div>
      </div>

      {actionError ? (
        <div className="rounded-[12px] border border-[#B3263E]/25 bg-[#FAE8EB] px-3 py-2 text-[13px] font-medium text-[#8C1C30]">
          {actionError}
        </div>
      ) : null}

      {profile.is_self ? (
        <Link
          href="/settings"
          onClick={() => onClose?.()}
          className="flex h-[50px] items-center justify-center rounded-[14px] border-0 bg-[#B8430A] text-[15px] font-bold text-white"
        >
          Edit profile
        </Link>
      ) : (
        <div className="flex gap-[10px]">
          <button
            type="button"
            disabled={messaging}
            onClick={() => void handleMessage()}
            className="h-[50px] flex-1 cursor-pointer rounded-[14px] border-0 bg-[#B8430A] text-[15px] font-bold text-white disabled:opacity-60"
          >
            {messaging ? "Opening…" : "Message"}
          </button>
          {telHref ? (
            <a
              href={telHref}
              className="flex h-[50px] flex-1 items-center justify-center rounded-[14px] border-0 bg-[#E6F2D5] text-[15px] font-bold text-[#2F6B1F]"
            >
              Call
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label="No phone number saved"
              className="h-[50px] flex-1 cursor-not-allowed rounded-[14px] border-0 bg-[#E6F2D5]/55 text-[15px] font-bold text-[#2F6B1F]/55"
            >
              Call
            </button>
          )}
        </div>
      )}

      {!profile.is_self ? (
        <div className="rounded-[16px] border border-[#F1E6D6] bg-white px-4 py-3 text-left">
          <div className="text-[13px] text-[#6B6367]">
            {profile.common_groups.length > 1
              ? "Groups in common"
              : "Group in common"}
          </div>
          {profile.common_groups.length > 0 ? (
            <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-1 font-semibold text-[#1F1A1D]">
              {profile.common_groups.map((group, idx) => (
                <Link
                  key={group.id}
                  href={`/chat/${group.id}`}
                  onClick={() => onClose?.()}
                  className="hover:underline"
                >
                  {group.name}
                  {idx < profile.common_groups.length - 1 ? "," : ""}
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-0.5 font-semibold text-[#1F1A1D]">
              Just you two so far
            </div>
          )}
        </div>
      ) : null}

      <Link
        href={profile.is_self ? "/saved" : `/saved?from=${encodeURIComponent(profile.id)}`}
        onClick={() => onClose?.()}
        className="flex h-[50px] items-center justify-center rounded-[14px] border border-[#F1E6D6] bg-white text-[15px] font-bold text-[#1F1A1D]"
      >
        {profile.saved_count > 0
          ? `See saved moments (${profile.saved_count})`
          : "See saved moments"}
      </Link>
    </div>
  );
}

export function ProfileSheetModal({
  target,
  onClose,
}: {
  target: string | null;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const [outcome, setOutcome] = useState<{
    target: string;
    profile: ProfileSheetData | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;

    fetch(`/api/users/${encodeURIComponent(target)}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          profile?: ProfileSheetData;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.profile) {
          setOutcome({
            target,
            profile: null,
            error: data.error ?? "Could not load this profile.",
          });
          return;
        }
        setOutcome({ target, profile: data.profile, error: null });
      })
      .catch(() => {
        if (!cancelled) {
          setOutcome({
            target,
            profile: null,
            error: "Could not reach the server. Please try again.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [target]);

  const loading = Boolean(target && outcome?.target !== target);
  const profile = outcome?.target === target ? outcome.profile : null;
  const error = outcome?.target === target ? outcome.error : null;

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    const focusTimer = setTimeout(() => closeButtonRef.current?.focus(), 0);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      clearTimeout(focusTimer);
    };
  }, [target, onClose]);

  if (!target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(31,26,29,0.5)]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={profile ? `${profile.name}’s profile` : "Profile"}
        className="w-full max-w-[390px]"
      >
        {loading ? (
          <div className="relative box-border flex w-full flex-col items-center gap-3 rounded-t-[28px] bg-[#FFF9EE] px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+28px)] text-center text-[#1F1A1D]">
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close profile"
              className="absolute top-[14px] right-[14px] flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[20px] leading-none text-[#1F1A1D]"
            >
              ×
            </button>
            <div className="mt-2 h-[96px] w-[96px] animate-pulse rounded-full bg-[#E7DFD6]" />
            <div className="h-6 w-32 animate-pulse rounded bg-[#E7DFD6]" />
            <div className="h-4 w-44 animate-pulse rounded bg-[#E7DFD6]" />
            <div className="mt-2 flex w-full gap-[10px]">
              <div className="h-[50px] flex-1 animate-pulse rounded-[14px] bg-[#E7DFD6]" />
              <div className="h-[50px] flex-1 animate-pulse rounded-[14px] bg-[#E7DFD6]" />
            </div>
          </div>
        ) : error ? (
          <div className="relative box-border flex w-full flex-col gap-3 rounded-t-[28px] bg-[#FFF9EE] px-5 pt-14 pb-[calc(env(safe-area-inset-bottom)+24px)] text-center text-[#1F1A1D]">
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close profile"
              className="absolute top-[14px] right-[14px] flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border border-[#F1E6D6] bg-white p-0 text-[20px] leading-none text-[#1F1A1D]"
            >
              ×
            </button>
            <p className="text-[14px] font-medium text-[#8C1C30]">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="h-[50px] w-full cursor-pointer rounded-[14px] border border-[#F1E6D6] bg-white text-[15px] font-bold text-[#1F1A1D]"
            >
              Close
            </button>
          </div>
        ) : profile ? (
          <ProfileCardContent
            profile={profile}
            onClose={onClose}
            closeButtonRef={closeButtonRef}
          />
        ) : null}
      </div>
    </div>
  );
}
