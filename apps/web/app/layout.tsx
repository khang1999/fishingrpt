import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { AppShell } from "@/components/shell/AppShell";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from "@/lib/seo/metadata";
import { ogImage } from "@/lib/seo/og";
import { SITE_NAME, SITE_URL, isIndexableBuild } from "@/lib/site";

import "./globals.css";

// IBM Plex Sans, Latin subset, served from this app (app/fonts) so the build needs no network
// access to Google Fonts. Same file Google serves for weights 400-600.
const plexSans = localFont({
  src: [
    { path: "./fonts/IBMPlexSans-latin.woff2", weight: "400", style: "normal" },
    { path: "./fonts/IBMPlexSans-latin.woff2", weight: "500", style: "normal" },
    { path: "./fonts/IBMPlexSans-latin.woff2", weight: "600", style: "normal" },
  ],
  variable: "--font-plex-sans",
  display: "swap",
});

// Montserrat (SIL Open Font License), Latin subset, for the wordmark only
const montserrat = localFont({
  src: [
    { path: "./fonts/Montserrat-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./fonts/Montserrat-latin-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: DEFAULT_TITLE, template: "%s — Fishing Report" },
  description: DEFAULT_DESCRIPTION,
  icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: "/generated/apple-touch-icon.png" },
  openGraph: { siteName: SITE_NAME, type: "website", locale: "en_US", images: [ogImage()] },
  twitter: { card: "summary_large_image", images: [ogImage().url] },
  robots: isIndexableBuild() ? undefined : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#121417" },
  ],
};

// Runs before first paint so a stored dark appearance never flashes light, nor a collapsed sidebar open
const themeScript = `(function(){try{var r=document.documentElement;var a=localStorage.getItem("fishingrpt:appearance");var d=a==="dark"||(a==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);r.dataset.theme=d?"dark":"light";if(localStorage.getItem("fishingrpt:sidebar")==="collapsed")r.dataset.sidebar="collapsed"}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={`${plexSans.variable} ${montserrat.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
