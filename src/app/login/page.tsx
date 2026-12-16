import LoginForm from "./LoginForm";
import { signInDemo } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-6">
      <div className="text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-700 text-3xl font-bold text-white">₫</div>
        <h1 className="text-2xl font-bold">Ví Hiểu Ý</h1>
        <p className="text-sm text-stone-500">Sổ thu chi cá nhân</p>
      </div>
      <LoginForm />
      <div className="flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />hoặc<span className="h-px flex-1 bg-stone-200" />
      </div>
      <form action={signInDemo}>
        <button className="w-full rounded-xl border border-emerald-700 py-3 font-semibold text-emerald-700">
          Dùng thử
        </button>
        {error === "demo" && (
          <p role="alert" className="mt-2 text-center text-sm text-red-600">Không thể mở tài khoản dùng thử</p>
        )}
      </form>
    </main>
  );
}
