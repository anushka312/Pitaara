import { redirect } from "next/navigation";
import Link from "next/link";
import { getAuthenticatedContext, getPostAuthRedirectPath } from "@/lib/auth/server";
import { ClosedBoxArt, OpenBoxArt, PitaaraLogo } from "@/components/PitaaraArt";

export default async function SplashPage() {
  const { user } = await getAuthenticatedContext();
  if (user) {
    const dest = await getPostAuthRedirectPath(user.id);
    redirect(dest);
  }

  return (
    <main className="relative -mx-4 -mt-6 flex min-h-dvh flex-col items-center justify-between overflow-hidden bg-cream px-6 pt-16 pb-10">
      {/* Decorative marigold top-right wave */}
      <svg
        viewBox="0 0 220 180"
        className="pointer-events-none absolute top-0 right-0 h-44 w-52"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M40 0 C50 60 110 80 155 110 C185 130 205 150 220 175 L220 0 Z"
          fill="#FDB022"
        />
      </svg>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative mb-2">
          <div className="animate-pitaara-pop">
            <OpenBoxArt stage="full" className="h-60 w-64" />
          </div>
          <div className="sr-only">
            <ClosedBoxArt />
          </div>
        </div>

        <PitaaraLogo color="#DF1B5B" micColor="#DF1B5B" size="lg" className="mt-1" />
        <p className="mt-1 text-base font-bold text-plum">
          Good things spill out.
        </p>

        <div className="mt-8 w-full max-w-xs space-y-3">
          <Link
            href="/login"
            className="inline-flex min-h-[54px] w-full items-center justify-center rounded-full bg-plum px-6 text-base font-bold text-white shadow-sm transition active:scale-[0.98] hover:bg-plum-hover"
          >
            Get started
          </Link>
          <Link
            href="/login?mode=signup"
            className="inline-flex min-h-[50px] w-full items-center justify-center rounded-full border-2 border-plum bg-white px-6 text-base font-bold text-plum transition hover:bg-primary-soft"
          >
            Create account
          </Link>
        </div>
      </div>

      {/* Bottom plum & green hills matching splash storyboard */}
      <svg
        viewBox="0 0 390 90"
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-20 w-full"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <path d="M180 90 C240 40 315 10 390 35 L390 90 Z" fill="#3D7A2C" />
        <path d="M0 40 C90 -5 180 75 280 55 C330 45 365 55 390 50 L390 90 L0 90 Z" fill="#A0215F" />
      </svg>
    </main>
  );
}
