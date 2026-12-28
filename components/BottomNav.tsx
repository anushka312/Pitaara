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
        aria-label="Main"
        className="fixed right-0 bottom-0 left-0 z-30 mx-auto flex h-[80px] max-w-[390px] items-center justify-around border-t border-[#F1E6D6] bg-white pb-[env(safe-area-inset-bottom)]"
      >
        {leftTabs.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-[52px] w-[64px] flex-col items-center justify-center gap-[2px] rounded-[16px] text-[11px] font-semibold transition-colors ${
                active ? "bg-[#FFE6CF] text-[#B8430A]" : "bg-transparent text-[#554D52]"
              }`}
            >
              <Icon className="h-[22px] w-[22px]" />
              <span className="truncate leading-none">{label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setRecordOpen(true)}
          aria-label="Record a moment"
          className="pitaara-nav-mic flex h-[64px] w-[64px] flex-none cursor-pointer items-center justify-center rounded-full text-white"
        >
          <MicIcon className="h-[26px] w-[26px]" />
        </button>

        {rightTabs.map(({ href, label, Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex h-[52px] w-[64px] flex-col items-center justify-center gap-[2px] rounded-[16px] text-[11px] font-semibold transition-colors ${
                active ? "bg-[#FFE6CF] text-[#B8430A]" : "bg-transparent text-[#554D52]"
              }`}
            >
              <Icon className="h-[22px] w-[22px]" />
              <span className="truncate leading-none">{label}</span>
            </Link>
          );
        })}
      </nav>

      <RecordModal
        open={recordOpen}
        onClose={() => setRecordOpen(false)}
        defaultDeliveryMode={defaultDeliveryMode}
      />
    </>
  );
}
