"use client";

import { useActionState } from "react";
import Button from "@/components/ui/Button";
import { signIn, type LoginState } from "./actions";

const input = "field min-h-12 w-full bg-transparent text-[1.0625rem] text-ink focus-visible:outline-none";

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
