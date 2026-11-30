import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import type { ReactNode } from "react";

import { AppShell } from "@/components/shell/AppShell";
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from "@/lib/seo/metadata";
import { ogImage } from "@/lib/seo/og";
import { SITE_NAME, SITE_URL, isIndexableBuild } from "@/lib/site";

import "./globals.css";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-sans",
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
    <html lang="en" data-theme="light" className={plexSans.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
