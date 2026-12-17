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
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col min-[481px]:border-x min-[481px]:border-rule">
      <header className="mx-6 border-b-[3px] border-double border-rule pb-6 pt-[calc(3.5rem+env(safe-area-inset-top))]">
        {/* the mark: a serif đ over one vermilion rule, the same as the app icon */}
        <div aria-hidden className="flex w-12 flex-col items-center">
          <span className="font-serif text-[3.5rem] font-light leading-none text-ink [font-variation-settings:'opsz'_72]">đ</span>
          <span className="mt-1 h-0.5 w-8 bg-accent" />
        </div>
        <h1 className="mt-6 text-hero font-light leading-none tracking-[-0.02em] [font-variation-settings:'opsz'_72]">
          Ví Hiểu Ý
        </h1>
        <p className="mt-3 text-body italic text-muted">Sổ thu chi cá nhân, ghi bằng lời của bạn.</p>
      </header>
      <main className="flex flex-1 flex-col px-6 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-8">
        <LoginForm />
        <div className="label my-8 flex items-center gap-3">
          <span className="h-px flex-1 bg-rule" />
          hoặc
          <span className="h-px flex-1 bg-rule" />
        </div>
        <form action={signInDemo} className="space-y-3">
          <Button type="submit" variant="secondary" fullWidth>
            Dùng thử
          </Button>
          <p className="text-center text-caption italic text-muted">Tài khoản mẫu, dữ liệu được làm mới mỗi ngày.</p>
          {error === "demo" && (
            <p role="alert" className="border-l-2 border-accent pl-3 text-body text-accent-text">
              Không thể mở tài khoản dùng thử
            </p>
          )}
        </form>
      </main>
    </div>
  );
}
