import type { Metadata } from "next";
import Link from "next/link";
import { PublicPageLayout } from "@/components/PublicPageLayout";

export const metadata: Metadata = {
  title: "About",
  description:
    "Discover Jot Komra, a free, open-source, offline-first workspace for visual notes, whiteboards, flashcards, and focused learning.",
  alternates: { canonical: "/about" },
  openGraph: {
    title: "About Jot Komra",
    description:
      "A local-first learning workspace that brings notes, visual canvases, and spaced-repetition flashcards together.",
    url: "/about",
    images: ["/icon-512.png"],
  },
};

const features = [
  {
    title: "Rich-text notes",
    description:
      "Write structured documents with a block editor, organize them into folders, and connect related ideas with backlinks.",
  },
  {
    title: "Infinite whiteboards",
    description:
      "Sketch, diagram, and arrange ideas on a visual canvas alongside your written notes.",
  },
  {
    title: "Spaced-repetition flashcards",
    description:
      "Create cards and review them with FSRS scheduling to bring due material back at useful intervals.",
  },
  {
    title: "Import and portability",
    description:
      "Bring in material from common study and note formats, and export a JSON backup of your Jot Komra workspace.",
  },
  {
    title: "Offline-first storage",
    description:
      "Your workspace is stored in this browser using IndexedDB. Jot Komra does not require an account or a Jot Komra-operated server.",
  },
];

export default function AboutPage() {
  return (
    <PublicPageLayout
      eyebrow="About Jot Komra"
      title="A calmer place to learn, think, and connect ideas."
      summary="Jot Komra is a free, open-source visual learning workspace. It brings structured notes, infinite canvases, and spaced-repetition flashcards together in one local-first app."
    >
      <section>
        <h2>One workspace for different ways of learning</h2>
        <p>
          Some ideas are best written down, some need a diagram, and some stick
          through active recall. Jot Komra combines these workflows so you can keep
          notes, visual thinking, and review material together instead of
          splitting them across unrelated tools.
        </p>
      </section>

      <section>
        <h2>What you can do with Jot Komra</h2>
        <ul className="space-y-5">
          {features.map((feature) => (
            <li key={feature.title}>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Private by design</h2>
        <p>
          Notes, drawings, and flashcards stay in your browser unless you choose
          to export them. Clearing browser data can remove your workspace, so
          make a backup before resetting or changing browsers. See the{" "}
          <Link href="/privacy">Privacy Policy</Link> for details.
        </p>
      </section>

      <section>
        <h2>Open source and built for the web</h2>
        <p>
          Jot Komra is built with Next.js, TypeScript, BlockNote, Excalidraw, and
          IndexedDB. The app can be deployed as a static site and does not
          require a Jot Komra backend. You can start using it in your browser.
        </p>
        <p>
          <Link href="/app">Open Jot Komra</Link> to create your own workspace.
        </p>
      </section>
    </PublicPageLayout>
  );
}
