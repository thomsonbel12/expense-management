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
      <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col min-[481px]:border-x min-[481px]:border-rule">
        {/* bottom padding clears the tab bar (and the entry line, on Trang chính: see globals.css) */}
        <main className="flex flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
          <div>{children}</div>
          {/* the lakeshore under the night band fills whatever room the page leaves, at least its own height */}
          <div aria-hidden className="shore min-h-36 flex-1" />
        </main>
        <BottomNav />
      </div>
    </>
  );
}
