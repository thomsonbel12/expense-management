"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(signIn, {});
  const input =
    "w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base outline-none focus:border-emerald-600";
  return (
    <form action={action} className="space-y-3">
      <input name="email" type="email" defaultValue={state.email} required autoComplete="email" placeholder="Email" className={input} />
      <input name="password" type="password" required autoComplete="current-password" placeholder="Mật khẩu" className={input} />
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="w-full rounded-xl bg-emerald-700 py-3 font-semibold text-white disabled:opacity-60">
        {pending ? "Đang đăng nhập..." : "Đăng nhập"}
      </button>
    </form>
  );
}
