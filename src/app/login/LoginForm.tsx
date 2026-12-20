"use client";

import { useActionState } from "react";
import Button from "@/components/ui/Button";
import { signIn, type LoginState } from "./actions";

// A filled box (not the app's underline) so email and password read as two distinct fields.
const input = "mt-1.5 min-h-12 w-full rounded-md border border-rule-strong bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] px-3 text-[1.0625rem] text-ink focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-5">
      <div>
        <label htmlFor="email" className="label block">Email</label>
        <input id="email" name="email" type="email" defaultValue={state.email} required autoComplete="email" inputMode="email" className={input} />
      </div>
      <div>
        <label htmlFor="password" className="label block">Mật khẩu</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={input} />
      </div>
      {state.error && (
        <p role="alert" className="border-l-2 border-accent pl-3 text-body text-accent-text">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending} fullWidth>
        {pending ? "Đang đăng nhập..." : "Đăng nhập"}
      </Button>
    </form>
  );
}
