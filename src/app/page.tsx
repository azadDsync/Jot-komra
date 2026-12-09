import type { Metadata } from "next";
import Link from "next/link";
import { LegacyWorkspaceRedirect } from "@/components/LegacyWorkspaceRedirect";
import { PublicPageLayout } from "@/components/PublicPageLayout";
import { siteUrl } from "@/lib/site-config";

const softwareStructuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Jot Komra",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web browser",
  browserRequirements: "IndexedDB and service-worker support",
  description:
    "An open-source, offline-first workspace for visual notes, whiteboards, and spaced-repetition flashcards.",
  url: siteUrl,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "Rich-text notes",
    "Infinite whiteboard canvases",
    "FSRS spaced-repetition flashcards",
    "Browser-local workspace storage",
    "Offline access",
  ],
};

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    title: "Jot Komra — Visual Learning Workspace",
    description:
      "Learn with private notes, infinite whiteboards, and spaced-repetition flashcards in a free, offline-first workspace.",
    url: "/",
    images: ["/icon-512.png"],
  },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(softwareStructuredData).replace(
            /</g,
            "\\u003c",
          ),
        }}
      />
      <LegacyWorkspaceRedirect />
      <PublicPageLayout
        eyebrow="Free · Open source · Offline-first"
        title="Make learning visual, organized, and yours."
        summary="Jot Komra brings rich-text notes, infinite whiteboards, and spaced-repetition flashcards together in one workspace. Your work stays in your browser, and you can keep learning offline."
      >
        <div className="flex flex-wrap gap-3">
          <Link
            className="rounded-full bg-[#2b2420] px-6 py-3 font-medium text-white no-underline"
            href="/app"
          >
            Open Jot Komra
          </Link>
          <Link
            className="rounded-full border border-[#26201c]/25 px-6 py-3 font-medium no-underline"
            href="/about"
          >
            Explore features
          </Link>
        </div>

        <section>
          <h2>One workspace, three ways to learn</h2>
          <ul className="space-y-4">
            <li>
              <strong>Write structured notes.</strong> Organize rich-text pages,
              folders, and related ideas.
            </li>
            <li>
              <strong>Think on an infinite canvas.</strong> Sketch diagrams and
              connect concepts visually.
            </li>
            <li>
              <strong>Remember with flashcards.</strong> Review with FSRS
              spaced-repetition scheduling.
            </li>
          </ul>
        </section>

        <section>
          <h2>Your workspace stays yours</h2>
          <p>
            Jot Komra saves your notes, drawings, and cards locally in your browser.
            There is no Jot Komra account or backend to set up. Export a backup when
            you want to move or preserve your work, and read the{" "}
            <Link href="/privacy">Privacy Policy</Link> for details.
          </p>
        </section>

        <section>
          <h2>Start with your own ideas</h2>
          <p>
            Create a workspace, bring in notes from supported formats, and
            connect what you learn. Your browser may remove local data, so keep
            a backup of anything important.
          </p>
          <Link className="font-semibold" href="/app">
            Launch the workspace →
          </Link>
        </section>

        <section>
          <h2>Frequently asked questions</h2>
          <details>
            <summary className="cursor-pointer font-semibold">
              Do I need an account?
            </summary>
            <p className="mt-2">
              No. Jot Komra runs in your browser and does not require an account.
            </p>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold">
              Does Jot Komra sync my workspace between devices?
            </summary>
            <p className="mt-2">
              No. Your workspace stays in the browser where you create it.
              Export a backup and import it on another device to move your work.
            </p>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold">
              Can I use Jot Komra offline?
            </summary>
            <p className="mt-2">
              After the app has loaded online and cached its assets, the
              workspace can reopen offline in the same browser.
            </p>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold">
              Is Jot Komra free and open source?
            </summary>
            <p className="mt-2">
              Yes. Jot Komra is open-source software distributed under the license
              in its source repository.
            </p>
          </details>
        </section>
      </PublicPageLayout>
    </>
  );
}
