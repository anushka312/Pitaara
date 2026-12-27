"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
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

  const tabs = [
    { href: "/home", label: t.navHome },
    { href: "/people", label: t.navPeople },
    { href: "/recap", label: t.navRecap },
    { href: "/settings", label: t.navSettings },
  ];

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <nav
        aria-label="Primary navigation"
        className="fixed right-0 bottom-0 left-0 z-30 mx-auto max-w-[390px] bg-nav-bg shadow-[0_-4px_16px_rgba(43,26,31,0.08)]"
      >
        <div className="relative grid grid-cols-5 items-center px-1 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.65rem)]">
          {/* Home & People */}
          {tabs.slice(0, 2).map((tab) => {
            const active = isActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[44px] items-center justify-center rounded-xl text-sm font-bold transition ${
                  active ? "text-plum" : "text-[#4D4648] hover:text-ink"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}

          {/* Center Floating Mic Button matching design zip */}
          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={() => setRecordOpen(true)}
              aria-label={t.recordTitle}
              className="absolute -top-6 flex h-[72px] w-[72px] items-center justify-center rounded-full bg-hot-pink text-white shadow-[0_8px_20px_rgba(223,27,91,0.38)] ring-4 ring-cream/60 transition active:scale-95 hover:brightness-105"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/mic-icon.png"
                alt={t.navMic}
                className="h-8 w-8 object-contain brightness-0 invert"
              />
            </button>
          </div>

          {/* Recap & Settings */}
          {tabs.slice(2).map((tab) => {
            const active = isActive(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[44px] items-center justify-center rounded-xl text-sm font-bold transition ${
                  active ? "text-plum" : "text-[#4D4648] hover:text-ink"
                }`}
              >
                {tab.label}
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
