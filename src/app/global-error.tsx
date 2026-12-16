"use client";

import { useEffect } from "react";
import ErrorScreen from "@/components/ErrorScreen";
import "./globals.css";

/** Replaces the root layout when even it fails: needs its own <html> and <body>. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="vi">
      <body className="font-sans antialiased">
        <main className="mx-auto min-h-dvh max-w-[480px] bg-giay">
          <ErrorScreen reset={reset} />
        </main>
      </body>
    </html>
  );
}
