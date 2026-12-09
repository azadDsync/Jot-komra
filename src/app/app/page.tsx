import type { Metadata } from "next";
import { KomraClientEntry } from "@/components/KomraClientEntry";

export const metadata: Metadata = {
  title: "Workspace",
  description: "Your private, offline-first Jot Komra learning workspace.",
  alternates: { canonical: "/app" },
  robots: {
    index: false,
    follow: true,
    googleBot: { index: false, follow: true },
  },
};

export default function WorkspacePage() {
  return <KomraClientEntry />;
}
