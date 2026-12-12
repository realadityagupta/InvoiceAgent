import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { SiteNav } from "@/components/site-nav";
import { SiteFooter } from "@/components/site-footer";
import { AccountMenu } from "@/components/account-menu";
import { Watermark } from "@/components/watermark";
import { ConsoleSignature } from "@/components/console-signature";
import { OWNER, COPYRIGHT } from "@/lib/owner";

// Satoshi (Fontshare, ITF Free Font License: see app/fonts/Satoshi-LICENSE.txt), self-hosted.
const satoshi = localFont({ src: "./fonts/Satoshi-Variable.woff2", weight: "300 900", variable: "--font-satoshi", display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

const TITLE = "BillBot: checks supplier bills before you pay";
const DESCRIPTION = "A robot helper that compares each supplier bill with what you ordered and what arrived, and asks you before any payment.";

export const metadata: Metadata = {
  // Absolute base for the link-preview image URL (app/opengraph-image.tsx).
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: TITLE, template: "%s · BillBot" },
  description: DESCRIPTION,
  applicationName: "BillBot",
  openGraph: { type: "website", siteName: "BillBot", title: TITLE, description: DESCRIPTION, locale: "en_US" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  authors: [{ name: OWNER }],
  creator: OWNER,
  publisher: OWNER,
  other: { copyright: COPYRIGHT, owner: OWNER },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${satoshi.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <SiteNav account={<Suspense><AccountMenu /></Suspense>} />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        <SiteFooter />
        <Watermark />
        <ConsoleSignature />
      </body>
    </html>
  );
}
