import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { UI_LANG_COOKIE, normalizeUiLang } from "@/lib/i18n";
import { I18nProvider } from "@/components/I18nProvider";
import "./globals.css";

const balooThambi2 = localFont({
  src: [
    { path: "../public/fonts/BalooThambi2-Regular.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/BalooThambi2-Medium.ttf", weight: "500", style: "normal" },
    { path: "../public/fonts/BalooThambi2-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../public/fonts/BalooThambi2-Bold.ttf", weight: "700", style: "normal" },
    { path: "../public/fonts/BalooThambi2-ExtraBold.ttf", weight: "800", style: "normal" },
  ],
  variable: "--font-baloo-thambi-2",
  display: "swap",
});

const justAnotherHand = localFont({
  src: [
    { path: "../public/fonts/JustAnotherHand-Regular.ttf", weight: "400", style: "normal" },
  ],
  variable: "--font-just-another-hand",
  display: "swap",
});

const mukta = localFont({
  src: [
    { path: "../public/fonts/Mukta-Regular.ttf", weight: "400", style: "normal" },
    { path: "../public/fonts/Mukta-Medium.ttf", weight: "500", style: "normal" },
    { path: "../public/fonts/Mukta-SemiBold.ttf", weight: "600", style: "normal" },
    { path: "../public/fonts/Mukta-Bold.ttf", weight: "700", style: "normal" },
    { path: "../public/fonts/Mukta-ExtraBold.ttf", weight: "800", style: "normal" },
  ],
  variable: "--font-mukta",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Pitaara",
    template: "%s · Pitaara",
  },
  description:
    "Good things spill out. Share family voice notes, photos, and weekly Pitaara moments in every listener's own language.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#FFFACB",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialLang = normalizeUiLang(cookieStore.get(UI_LANG_COOKIE)?.value);

  return (
    <html
      lang={initialLang}
      className={`${balooThambi2.variable} ${justAnotherHand.variable} ${mukta.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <I18nProvider initialLang={initialLang}>
          <div className="relative mx-auto min-h-dvh w-full max-w-[390px] bg-bg px-4 pt-6 pb-28 shadow-[0_0_40px_rgba(43,26,31,0.08)]">
            {children}
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}
