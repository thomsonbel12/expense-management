import Scene from "@/components/Scene";
import Button from "@/components/ui/Button";
import LoginForm from "./LoginForm";
import { signInDemo } from "./actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <>
      <Scene />
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col bg-transparent min-[481px]:border-x min-[481px]:border-line">
        <header className="oly border-b border-line pb-8 pl-10 pr-5 pt-[calc(3rem+env(safe-area-inset-top))]">
          <div
            aria-hidden
            className="flex size-14 items-center justify-center rounded-card bg-tim text-screen font-bold text-white"
          >
            đ
          </div>
          <h1 className="mt-4 text-screen font-bold leading-10">Ví Hiểu Ý</h1>
          <p className="text-body text-muted">Sổ thu chi cá nhân, ghi bằng lời của bạn.</p>
        </header>
        <main className="flex flex-1 flex-col gap-6 px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-8">
          <LoginForm />
          <div className="flex items-center gap-3 text-caption text-muted">
            <span className="h-px flex-1 bg-line" />
            hoặc
            <span className="h-px flex-1 bg-line" />
          </div>
          <form action={signInDemo} className="space-y-2">
            <Button type="submit" variant="secondary" fullWidth className="min-h-12">
              Dùng thử
            </Button>
            <p className="text-center text-caption text-muted">Tài khoản mẫu, dữ liệu được làm mới mỗi ngày.</p>
            {error === "demo" && (
              <p role="alert" className="text-center text-body text-ra-warn">
                Không thể mở tài khoản dùng thử
              </p>
            )}
          </form>
        </main>
      </div>
    </>
  );
}
