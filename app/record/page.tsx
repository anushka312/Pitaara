import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeftIcon } from "@/components/Icons";
import { RecordClient } from "@/components/posts/RecordClient";
import { requirePageProfile } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Record",
};

export default async function RecordPage() {
  await requirePageProfile();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex h-[72px] flex-none items-center gap-3">
        <Link
          href="/home"
          aria-label="Back"
          className="flex h-[44px] w-[44px] flex-none items-center justify-center rounded-full border border-[#F1E6D6] bg-white text-[#1F1A1D]"
        >
          <ChevronLeftIcon className="h-5 w-5" />
        </Link>
        <h1 className="m-0 flex-1 text-[18px] font-extrabold text-[#1F1A1D]">
          Record
        </h1>
      </header>

      <main className="flex-1 pb-6">
        <RecordClient />
      </main>
    </div>
  );
}
