import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeInitScript } from "@/components/ThemeInitScript";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ServiceWorkerRegistrar } from "@/components/ServiceWorkerRegistrar";
import { AnalyticsConsent } from "@/components/AnalyticsConsent";
import { siteUrl } from "@/lib/site-config";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Jot Komra — Visual Learning Workspace",
    template: "%s | Jot Komra",
  },
  description:
    "Open-source offline-first visual learning workspace combining structured notes, infinite canvases, and FSRS spaced-repetition flashcards.",
  applicationName: "Jot Komra",
  keywords: [
    "visual learning workspace",
    "offline notes",
    "whiteboard",
    "spaced repetition flashcards",
    "open source",
    "local first",
  ],
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    siteName: "Jot Komra",
    title: "Jot Komra — Visual Learning Workspace",
    description:
      "An open-source, offline-first workspace for visual notes, whiteboards, and spaced-repetition flashcards.",
    url: siteUrl,
    images: [
      {
        url: "/icon-512.png",
        width: 512,
        height: 512,
        alt: "Jot Komra visual learning workspace",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Jot Komra — Visual Learning Workspace",
    description:
      "An open-source, offline-first workspace for visual notes, whiteboards, and spaced-repetition flashcards.",
    images: ["/icon-512.png"],
  },
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        verification: {
          google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
        },
      }
    : {}),
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/komra-icon.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Jot Komra",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#19191b" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-ui="notebook"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="h-screen w-screen overflow-hidden"
      >
        <ThemeInitScript />
        <ServiceWorkerRegistrar />
        <ThemeProvider>
          {children}
          <AnalyticsConsent />
        </ThemeProvider>
      </body>
    </html>
  );
}
