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
    { href: "/recap", label: "Recap", Icon: GiftBoxIcon },
    { href: "/settings", label: t.navSettings, Icon: SettingsIcon },
  ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <nav
        aria-label="Primary navigation"
        className="fixed right-0 bottom-0 left-0 z-30 mx-auto max-w-[390px] border-t border-line bg-surface"
      >
        <div className="grid grid-cols-5 items-center px-1.5 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)]">
          {leftTabs.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[14px] px-1 py-1 transition-colors ${
                  active ? "text-plum" : "text-muted hover:text-ink"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
                <span className={`truncate text-[11px] leading-tight ${active ? "font-bold" : "font-medium"}`}>
                  {label}
                </span>
              </Link>
            );
          })}

          {/* Rounded-square mic action button */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setRecordOpen(true)}
              aria-label={t.recordTitle}
              className="flex h-[50px] w-[50px] cursor-pointer items-center justify-center rounded-[16px] bg-plum text-white transition-transform active:scale-95 hover:bg-plum-hover"
            >
              <MicIcon className="h-[22px] w-[22px] stroke-[2]" />
            </button>
          </div>

          {rightTabs.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[14px] px-1 py-1 transition-colors ${
                  active ? "text-plum" : "text-muted hover:text-ink"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.2]" : "stroke-[1.8]"}`} />
                <span className={`truncate text-[11px] leading-tight ${active ? "font-bold" : "font-medium"}`}>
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
