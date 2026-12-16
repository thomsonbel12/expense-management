import BottomNav from "@/components/BottomNav";
import Scene from "@/components/Scene";
import { requireUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <>
      <Scene />
      {/* phones get the full width; wider screens get a centered 480px column over the scene */}
      <div className="mx-auto min-h-dvh max-w-[480px] bg-transparent min-[481px]:border-x min-[481px]:border-line">
        {/* bottom padding leaves room for the nav (and Task 7's entry bar above it) */}
        <main className="pb-[calc(7.5rem+env(safe-area-inset-bottom))]">{children}</main>
        <BottomNav />
      </div>
    </>
  );
}
