"use client";

import { useEffect } from "react";
import ErrorScreen from "@/components/ErrorScreen";
import ThemeScript from "@/components/ThemeScript";
import ThemeSync from "@/components/ThemeSync";
import { fontVars } from "./fonts";
import "./globals.css";

/** Replaces the root layout when even it fails: needs its own <html> and <body>. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="vi" className={fontVars} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <main className="mx-auto min-h-dvh max-w-[480px]">
          <ErrorScreen reset={reset} />
        </main>
        {/* this <html> is rendered by React, which drops the attribute the head script set: apply it again */}
        <ThemeSync />
      </body>
    </html>
  );
}
