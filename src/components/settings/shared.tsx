"use client";

import { useState, useTransition } from "react";
import type { SettingsResult } from "@/app/(app)/cai-dat/actions";

export const NETWORK_ERROR = "Chưa kết nối được, bạn kiểm tra mạng rồi thử lại nhé";

export const inputCls =
  "min-h-11 w-full rounded-control border border-line bg-field px-3 text-body text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tim-text";

/** Runs a server action; a thrown error (network, server crash) becomes an inline message. */
export function useSettingsAction(onDone?: () => void) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<SettingsResult>) => {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) return setError(res.error);
        onDone?.();
      } catch {
        setError(NETWORK_ERROR);
      }
    });
  };
  return { error, setError, pending, run };
}

export function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <label htmlFor={htmlFor} className="mb-1.5 block text-caption font-medium text-muted">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-caption text-muted">{hint}</p>}
    </div>
  );
}

export function ErrorLine({ error }: { error: string | null }) {
  return (
    <p role="alert" className={`mt-3 min-h-[1.375rem] rounded-control text-body font-medium text-ra-warn ${error ? "bg-card px-3" : ""}`}>
      {error}
    </p>
  );
}
