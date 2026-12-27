import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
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

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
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
  themeColor: "#FBF6EC",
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
      className={`${bricolageGrotesque.variable} ${plusJakartaSans.variable} ${justAnotherHand.variable} ${mukta.variable}`}
    >
      <body className="min-h-dvh antialiased">
        <I18nProvider initialLang={initialLang}>
          <div className="pitaara-shell relative mx-auto min-h-dvh w-full max-w-[430px] overflow-x-clip px-5 pt-5 pb-32 shadow-[0_0_80px_rgba(34,20,26,0.09)] sm:my-0 sm:border-x sm:border-line">
            {children}
          </div>
        </I18nProvider>
      </body>
    </html>
  );
}
