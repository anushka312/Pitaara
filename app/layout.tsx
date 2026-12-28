import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import localFont from "next/font/local";
import { cookies } from "next/headers";
import { UI_LANG_COOKIE, normalizeUiLang } from "@/lib/i18n";
import { I18nProvider } from "@/components/I18nProvider";
import "./globals.css";

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-bricolage",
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
  themeColor: "#FAF8F4",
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
      className={`${bricolageGrotesque.variable} ${mukta.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <I18nProvider initialLang={initialLang}>
          <div className="relative mx-auto min-h-dvh w-full max-w-[390px] overflow-x-clip bg-bg px-5 pt-6 pb-28 sm:border-x sm:border-line">
            {children}
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}
