import Link from "next/link";
import { BigButton } from "@/components/BigButton";

export default function LandingPage() {
  return (
    <main className="flex min-h-[75dvh] flex-col justify-center gap-6">
      <div className="space-y-3">
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-ink">
          Pitaara
        </h1>
        <p className="text-base leading-relaxed text-muted">
          Family and friends share small moments by voice, text, or photo — sent
          now or kept for a weekly recap box, heard in each listener&apos;s own
          language.
        </p>
      </div>

      <div className="space-y-3">
        <Link href="/login" className="block">
          <BigButton>Continue</BigButton>
        </Link>
        <Link href="/home" className="block">
          <BigButton variant="secondary">Preview Home</BigButton>
        </Link>
      </div>
    </main>
  );
}
