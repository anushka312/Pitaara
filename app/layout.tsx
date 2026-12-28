import type { Metadata, Viewport } from "next";
import {
  Baloo_2,
  Bricolage_Grotesque,
  Figtree,
  Kalam,
  Noto_Sans_Devanagari,
} from "next/font/google";
import { cookies } from "next/headers";
import { UI_LANG_COOKIE, normalizeUiLang } from "@/lib/i18n";
import { I18nProvider } from "@/components/I18nProvider";
import { ProfileProvider } from "@/components/profile/ProfileProvider";
import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-bricolage",
  display: "swap",
});

const baloo2 = Baloo_2({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-baloo-2",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

const kalam = Kalam({
  subsets: ["latin", "devanagari"],
  weight: ["700"],
  variable: "--font-kalam",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600"],
  variable: "--font-noto-devanagari",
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
  themeColor: "#FFD29A",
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
      className={`${bricolageGrotesque.variable} ${baloo2.variable} ${figtree.variable} ${kalam.variable} ${notoDevanagari.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <I18nProvider initialLang={initialLang}>
          <ProfileProvider>
            <div className="pitaara-shell relative mx-auto min-h-dvh w-full max-w-[390px] overflow-x-clip px-5 pt-0 pb-24">
              {children}
            </div>
          </ProfileProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
