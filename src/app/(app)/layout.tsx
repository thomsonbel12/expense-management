import BottomNav from "@/components/BottomNav";
import LiveSync from "@/components/LiveSync";
import { requireUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      {/* the demo is one shared account: no live sync, visitors would see each other's entries */}
      {!user.isDemo && <LiveSync userId={user.id} />}
      {/* phones get the full width; wider screens get a centred 480px column between two rules */}
      <div className="mx-auto min-h-dvh max-w-[480px] min-[481px]:border-x min-[481px]:border-rule">
        {/* bottom padding clears the tab bar; Trang chính adds its own spacer for the entry line above it */}
        <main className="pb-[calc(4.5rem+env(safe-area-inset-bottom))]">{children}</main>
        <BottomNav />
      </div>
    </>
  );
}
