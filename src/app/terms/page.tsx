import type { Metadata } from "next";
import { PublicPageLayout } from "@/components/PublicPageLayout";

export const metadata: Metadata = {
  title: "Terms of Use",
  description:
    "Read the terms for using Jot Komra, an open-source, local-first visual learning workspace.",
  alternates: { canonical: "/terms" },
  openGraph: {
    title: "Jot Komra Terms of Use",
    description:
      "Terms for using Jot Komra's browser-based visual learning workspace.",
    url: "/terms",
    images: ["/icon-512.png"],
  },
};

export default function TermsPage() {
  return (
    <PublicPageLayout
      eyebrow="Terms"
      title="Terms of Use"
      summary="These terms describe the basic conditions for using the Jot Komra website and app."
    >
      <p className="text-sm text-[#7c7065]">
        Last updated: December 9, 2026
      </p>

      <section>
        <h2>Using Jot Komra</h2>
        <p>
          You may use Jot Komra for lawful personal, educational, or professional
          purposes. You are responsible for the content you create, import,
          export, or store in your browser and for keeping your own backups.
        </p>
      </section>

      <section>
        <h2>Open-source software</h2>
        <p>
          Jot Komra is distributed under the license included with its source code.
          Third-party components may have their own licenses and terms. Nothing
          on this page changes those licenses.
        </p>
      </section>

      <section>
        <h2>Availability and warranty</h2>
        <p>
          The website and app are provided as available, without a promise that
          they will always be uninterrupted, error-free, or suitable for a
          particular purpose. To the extent allowed by applicable law, the
          maintainers are not responsible for loss of locally stored data;
          keep backups of anything important.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>
          These terms may be updated as Jot Komra changes. Continued use after an
          update means you accept the revised terms to the extent permitted by
          applicable law.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          Questions about these terms can be sent to the Jot Komra maintainers at{" "}
          <a href="mailto:komra.contact@gmail.com">komra.contact@gmail.com</a>.
        </p>
      </section>
    </PublicPageLayout>
  );
}
