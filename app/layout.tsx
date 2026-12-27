import type { Metadata, Viewport } from "next";
import { Baloo_2, Gochi_Hand, Mukta } from "next/font/google";
import { cookies } from "next/headers";
import { UI_LANG_COOKIE, normalizeUiLang } from "@/lib/i18n";
import { I18nProvider } from "@/components/I18nProvider";
import "./globals.css";

const baloo2 = Baloo_2({
  subsets: ["latin", "devanagari"],
  weight: ["600", "700", "800"],
  variable: "--font-baloo-2",
  display: "swap",
});

const gochiHand = Gochi_Hand({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-gochi-hand",
  display: "swap",
});

const mukta = Mukta({
  subsets: ["latin", "devanagari"],
  weight: ["400", "500", "600", "700"],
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
      className={`${baloo2.variable} ${gochiHand.variable} ${mukta.variable}`}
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
