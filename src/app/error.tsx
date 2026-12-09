"use client";

import { useEffect } from "react";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Jot Komra page rendering failed", error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#f8f2e4] px-6 text-center text-[#26201c]">
      <h1 className="text-2xl font-semibold">This page could not be opened</h1>
      <p className="max-w-lg text-[#544a42]">
        Try loading it again. If this keeps happening, return to the workspace
        and export a backup before clearing this site&apos;s browser data.
      </p>
      {error.digest && (
        <p className="text-sm text-[#7c7065]">
          Error reference: {error.digest}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <button
          className="rounded-full bg-[#2b2420] px-5 py-2.5 font-medium text-white"
          onClick={retry}
          type="button"
        >
          Try again
        </button>
        <a
          className="rounded-full border border-[#26201c]/25 px-5 py-2.5 font-medium"
          href="/app"
        >
          Go to workspace
        </a>
      </div>
    </main>
  );
}
