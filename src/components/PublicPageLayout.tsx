import Link from "next/link";
import type { ReactNode } from "react";

export function PublicPageLayout({
  eyebrow,
  title,
  summary,
  children,
}: {
  eyebrow: string;
  title: string;
  summary: string;
  children: ReactNode;
}) {
  return (
    <div className="h-screen overflow-y-auto bg-[#f8f2e4] text-[#26201c]">
      <header className="border-b border-[#26201c]/15">
        <nav
          aria-label="Main navigation"
          className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5"
        >
          <Link className="text-xl font-bold tracking-tight" href="/">
            Jot Komra
          </Link>
          <div className="flex items-center gap-5 text-sm">
            <Link className="hover:underline" href="/about">
              About
            </Link>
            <Link className="hover:underline" href="/privacy">
              Privacy
            </Link>
            <Link className="hover:underline" href="/terms">
              Terms
            </Link>
            <Link className="rounded-full bg-[#2b2420] px-4 py-2 text-white" href="/app">
              Open app
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
        <p className="mb-4 text-sm font-semibold tracking-[0.16em] text-[#8c5a19] uppercase">
          {eyebrow}
        </p>
        <h1 className="text-4xl leading-tight font-bold tracking-tight sm:text-5xl">
          {title}
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-8 text-[#544a42]">
          {summary}
        </p>
        <div className="prose-komra mt-12 space-y-10">{children}</div>
      </main>

      <footer className="border-t border-[#26201c]/15">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-6 py-7 text-sm text-[#544a42] sm:flex-row sm:items-center sm:justify-between">
          <p>Jot Komra is open-source software for learning and making.</p>
          <div className="flex gap-5">
            <Link className="hover:underline" href="/about">
              About
            </Link>
            <Link className="hover:underline" href="/privacy">
              Privacy
            </Link>
            <Link className="hover:underline" href="/terms">
              Terms
            </Link>
            <a className="hover:underline" href="mailto:komra.contact@gmail.com">
              Contact
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
