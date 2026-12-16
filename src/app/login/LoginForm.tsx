"use client";

import { useActionState } from "react";
import Button from "@/components/ui/Button";
import { signIn, type LoginState } from "./actions";

const field =
  "min-h-12 w-full rounded-control border border-line bg-field px-4 text-body text-ink transition-colors";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-body font-medium">Email</label>
        <input id="email" name="email" type="email" defaultValue={state.email} required autoComplete="email" inputMode="email" className={field} />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-body font-medium">Mật khẩu</label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className={field} />
      </div>
      {state.error && <p role="alert" className="rounded-control bg-card px-3 py-2 text-body text-ra-warn">{state.error}</p>}
      <Button type="submit" disabled={pending} fullWidth className="min-h-12">
        {pending ? "Đang đăng nhập..." : "Đăng nhập"}
      </Button>
    </form>
  );
}
