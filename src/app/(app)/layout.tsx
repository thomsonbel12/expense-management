import BottomNav from "@/components/BottomNav";
import { requireUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    // phones get the full width; wider screens get a centered 480px column
    <div className="mx-auto min-h-dvh max-w-[480px] bg-giay min-[481px]:border-x min-[481px]:border-line">
      {/* bottom padding leaves room for the nav (and Task 7's entry bar above it) */}
      <main className="pb-[calc(6rem+env(safe-area-inset-bottom))]">{children}</main>
      <BottomNav />
    </div>
  );
}
