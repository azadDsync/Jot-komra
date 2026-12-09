"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("Jot Komra failed to initialize", error);
  }, [error]);

  return (
    <html lang="en">
      <head>
        <title>Jot Komra could not load</title>
      </head>
      <body
        style={{
          alignItems: "center",
          background: "#f8f2e4",
          color: "#26201c",
          display: "flex",
          fontFamily: "system-ui, sans-serif",
          justifyContent: "center",
          minHeight: "100vh",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <main>
          <h1>Jot Komra could not load</h1>
          <p>Try again, or open the public home page for help and privacy details.</p>
          <button onClick={retry} type="button">
            Try again
          </button>{" "}
          <Link href="/">Home</Link>
        </main>
      </body>
    </html>
  );
}
