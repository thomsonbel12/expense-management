"use client";

import { useState, useTransition } from "react";
import type { SettingsResult } from "@/app/(app)/cai-dat/actions";

export const NETWORK_ERROR = "Chưa kết nối được, bạn kiểm tra mạng rồi thử lại nhé";

export const inputCls =
  "field min-h-12 w-full bg-transparent text-[1.0625rem] text-ink focus-visible:outline-none";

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
    <div className="mt-5">
      <label htmlFor={htmlFor} className="label block">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-caption italic text-muted">{hint}</p>}
    </div>
  );
}

export function ErrorLine({ error }: { error: string | null }) {
  return (
    <p role="alert" className="mt-3 min-h-6 text-body text-accent-text">
      {error}
    </p>
  );
}
