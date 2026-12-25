import type { Metadata, Viewport } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Pitaara",
    template: "%s · Pitaara",
  },
  description:
    "Family and friends share small moments by voice, text, or photo, sent now or kept for a weekly recap box in each listener's own language.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${fraunces.variable}`}
    >
      <body className="min-h-dvh bg-bg text-ink antialiased">
        <div className="mx-auto min-h-dvh max-w-md bg-bg px-5 pt-8 pb-28">
          {children}
        </div>
      </body>
    </html>
  );
}
