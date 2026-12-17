import Scene from "@/components/Scene";
import Button from "@/components/ui/Button";
import LoginForm from "./LoginForm";
import { signInDemo } from "./actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <>
      <Scene />
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-transparent">
        <header className="px-6 pb-6 pt-[calc(3rem+env(safe-area-inset-top))]">
          <div
            aria-hidden
            className="accent-fill accent-glow flex size-14 items-center justify-center rounded-card text-screen font-bold text-on-tim"
          >
            đ
          </div>
          <h1 className="mt-4 text-screen font-bold leading-10">Ví Hiểu Ý</h1>
          <p className="hero-chip inline-block rounded-2xl px-3 py-0.5 text-body text-muted">
            Sổ thu chi cá nhân, ghi bằng lời của bạn.
          </p>
        </header>
        <main className="flex flex-1 flex-col px-4 pb-[calc(2rem+env(safe-area-inset-bottom))]">
          <div className="glass-strong flex flex-col gap-6 rounded-panel p-5">
            <LoginForm />
            <div className="flex items-center gap-3 text-caption text-muted">
              <span className="h-px flex-1 bg-line" />
              hoặc
              <span className="h-px flex-1 bg-line" />
            </div>
            <form action={signInDemo} className="space-y-2">
              <Button
                type="submit"
                variant="secondary"
                fullWidth
                className="min-h-12"
              >
                Dùng thử
              </Button>
              <p className="text-center text-caption text-muted">
                Tài khoản mẫu, dữ liệu được làm mới mỗi ngày.
              </p>
              {error === "demo" && (
                <p
                  role="alert"
                  className="rounded-control bg-card px-3 py-2 text-center text-body text-ra-warn"
                >
                  Không thể mở tài khoản dùng thử
                </p>
              )}
            </form>
          </div>
        </main>
      </div>
    </>
  );
}
