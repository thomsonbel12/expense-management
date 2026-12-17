import BottomNav from "@/components/BottomNav";
import LiveSync from "@/components/LiveSync";
import Scene from "@/components/Scene";
import { requireUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      {/* the demo is one shared account: no live sync, visitors would see each other's entries */}
      {!user.isDemo && <LiveSync userId={user.id} />}
      <Scene />
      {/* phones get the full width; wider screens get a centered 480px column over the scene */}
      <div className="mx-auto min-h-dvh max-w-[480px] bg-transparent min-[481px]:border-x min-[481px]:border-line">
        {/* bottom padding clears the nav pill; Trang chính adds its own spacer for the entry bar above the nav */}
        <main className="pb-[calc(5.5rem+env(safe-area-inset-bottom))]">{children}</main>
        <BottomNav />
      </div>
    </>
  );
}
