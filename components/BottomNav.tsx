"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  GiftBoxIcon,
  HomeIcon,
  MicIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/Icons";
import { useI18n } from "@/components/I18nProvider";
import { RecordModal } from "@/components/record/RecordModal";

export function BottomNav({
  defaultDeliveryMode,
}: {
  defaultDeliveryMode?: "now" | "recap";
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [recordOpen, setRecordOpen] = useState(false);

  const leftTabs = [
    { href: "/home", label: t.navHome, Icon: HomeIcon },
    { href: "/people", label: t.navPeople, Icon: UsersIcon },
  ];
  const rightTabs = [
    { href: "/recap", label: t.navRecap, Icon: GiftBoxIcon },
    { href: "/settings", label: t.navSettings, Icon: SettingsIcon },
  ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <nav
        aria-label="Primary navigation"
        className="pointer-events-none fixed right-0 bottom-0 left-0 z-30 mx-auto max-w-[430px] px-3.5 pb-[calc(env(safe-area-inset-bottom)+0.85rem)]"
      >
        <div className="pitaara-glass pointer-events-auto relative grid grid-cols-5 items-center rounded-[28px] px-1.5 py-1.5 shadow-[0_14px_38px_-10px_rgba(34,20,26,0.22),0_2px_8px_rgba(34,20,26,0.06)]">
          {/* Home & People */}
          {leftTabs.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`group flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-[20px] px-1 py-1.5 transition-all duration-200 ${
                  active
                    ? "bg-plum/10 text-plum"
                    : "text-muted hover:bg-ink/[0.04] hover:text-ink"
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] transition-transform duration-200 ${
                    active ? "scale-105 stroke-[2.2]" : "group-hover:scale-105"
                  }`}
                />
                <span
                  className={`truncate text-[10px] leading-tight tracking-tight ${
                    active ? "font-extrabold" : "font-semibold"
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}

          {/* Elevated Signature Voice Button */}
          <div className="relative flex items-center justify-center">
            <button
              type="button"
              onClick={() => setRecordOpen(true)}
              aria-label={t.recordTitle}
              className="animate-pitaara-mic-glow absolute -top-7 flex h-[62px] w-[62px] items-center justify-center rounded-full bg-gradient-to-br from-[#F4346E] via-[#E5205A] to-[#9B1D56] text-white ring-[4px] ring-cream transition-all duration-200 hover:scale-105 hover:brightness-105 active:scale-92"
            >
              <MicIcon className="h-[26px] w-[26px] stroke-[2.2]" />
            </button>
          </div>

          {/* Pitaara & Settings */}
          {rightTabs.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`group flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-[20px] px-1 py-1.5 transition-all duration-200 ${
                  active
                    ? "bg-plum/10 text-plum"
                    : "text-muted hover:bg-ink/[0.04] hover:text-ink"
                }`}
              >
                <Icon
                  className={`h-[19px] w-[19px] transition-transform duration-200 ${
                    active ? "scale-105 stroke-[2.2]" : "group-hover:scale-105"
                  }`}
                />
                <span
                  className={`truncate text-[10px] leading-tight tracking-tight ${
                    active ? "font-extrabold" : "font-semibold"
                  }`}
                >
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode={defaultDeliveryMode}
      />
    </>
  );
}
