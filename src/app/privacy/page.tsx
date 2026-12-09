import type { Metadata } from "next";
import { AnalyticsPreferencesButton } from "@/components/AnalyticsConsent";
import { PublicPageLayout } from "@/components/PublicPageLayout";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Learn how Jot Komra stores workspace data in your browser and how optional, consent-based Google Analytics works.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Jot Komra Privacy Policy",
    description:
      "How Jot Komra handles locally stored workspace data and optional analytics.",
    url: "/privacy",
    images: ["/icon-512.png"],
  },
};

export default function PrivacyPage() {
  return (
    <PublicPageLayout
      eyebrow="Privacy"
      title="Privacy Policy"
      summary="Jot Komra is designed to keep your learning workspace on your device. This page explains what the app stores and what changes when optional analytics is enabled."
    >
      <p className="text-sm text-[#7c7065]">
        Last updated: December 9, 2026
      </p>

      <section>
        <h2>Workspace information</h2>
        <p>
          Jot Komra stores notes, folders, canvas scenes, flashcards, preferences,
          and related workspace data in IndexedDB in the browser you are using.
          Jot Komra does not require an account, and the app does not send this
          workspace content to a Jot Komra-operated server.
        </p>
        <p>
          Your browser may remove local data when you clear site data, use
          private browsing, or your device runs low on storage. Export a backup
          from the app&apos;s Settings before clearing browser data or changing
          devices. Imports and exports are processed by the app in your browser.
        </p>
      </section>

      <section>
        <h2>Optional Google Analytics</h2>
        <p>
          The Jot Komra maintainers may configure Google Analytics to understand
          visits to the public site. Analytics is disabled unless a measurement
          ID is configured, and Google&apos;s script is not loaded until you
          choose &ldquo;Allow analytics.&rdquo; If enabled, Jot Komra sends
          page-view events for the current page path, not your workspace
          content. You can reject analytics or change your choice below.
          Google may process technical and usage information under its own
          terms and privacy policy. The property owner controls Google
          Analytics data-retention settings.
        </p>
        <AnalyticsPreferencesButton />
      </section>

      <section>
        <h2>Service worker and browser storage</h2>
        <p>
          Jot Komra can cache app assets in your browser to support offline use.
          This cache is separate from your workspace database. You can remove
          both through your browser&apos;s site-data controls.
        </p>
      </section>

      <section>
        <h2>Third-party services</h2>
        <p>
          Jot Komra is hosted as a static website on Cloudflare Pages and does not
          require a Jot Komra backend. Cloudflare and the domain provider may
          process connection information such as IP address and request
          metadata to deliver and protect the site, under their own policies.
          If Analytics is configured and you consent, your browser also
          connects to Google&apos;s analytics service.
        </p>
      </section>

      <section>
        <h2>Your choices and data requests</h2>
        <p>
          You can reject or withdraw optional Analytics consent using the
          controls above. Workspace data is stored in your browser and can be
          removed through Jot Komra&apos;s settings or your browser&apos;s site-data
          controls. For questions or privacy requests, contact the Jot Komra
          maintainers at{" "}
          <a href="mailto:komra.contact@gmail.com">komra.contact@gmail.com</a>.
        </p>
      </section>

      <section>
        <h2>Changes and contact</h2>
        <p>
          This policy may be updated when the app or its optional services
          change. It was last reviewed on December 9, 2026. The Jot Komra
          maintainers can be reached at{" "}
          <a href="mailto:komra.contact@gmail.com">komra.contact@gmail.com</a>.
        </p>
      </section>
    </PublicPageLayout>
  );
}
