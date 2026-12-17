"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { createSyncController, isBusy, shouldRefreshOnVisible } from "@/lib/live-sync";

// every user table the app shows; each has a user_id column (profiles: user_id is its key)
const FILTERED_TABLES = ["transactions", "debts", "debt_events", "categories", "recurring_items", "profiles"] as const;

let mountSeq = 0;

/**
 * Live sync, like Messenger: when data changes in another tab/device of the same user, this tab
 * re-fetches without a reload. Events are only a "something changed" signal (payloads ignored);
 * the refresh itself goes through the normal RLS-protected server render. Never mounted for the
 * shared demo account (see the app layout). Renders nothing.
 */
export default function LiveSync({ userId }: { userId: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createBrowserSupabase();
    const controller = createSyncController({
      refresh: () => router.refresh(),
      isBusy: () => isBusy(document),
    });
    let cancelled = false;
    let connectedBefore = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return; // not signed in: do nothing
      supabase.realtime.setAuth(data.session.access_token);

      const ch = supabase.channel(`live-sync:${userId}:${++mountSeq}`);
      for (const table of FILTERED_TABLES) {
        ch.on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` },
          () => controller.notify(),
        );
      }
      // DELETE events cannot be filtered per user (and carry only the primary key); see migration 0006.
      // Any delete anywhere just triggers one harmless debounced refresh.
      for (const table of FILTERED_TABLES) {
        ch.on("postgres_changes", { event: "DELETE", schema: "public", table }, () => controller.notify());
      }
      ch.subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (connectedBefore) controller.request(); // re-connect: catch up on missed events
        connectedBefore = true;
      });
      channel = ch;
    })();

    // follow token refreshes so the socket keeps authorising as this user
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) supabase.realtime.setAuth(session.access_token);
    });

    let hiddenSince: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenSince = Date.now();
        return;
      }
      if (shouldRefreshOnVisible(hiddenSince, Date.now())) controller.request();
      hiddenSince = null;
    };
    const onOnline = () => controller.request();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      controller.dispose();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      sub.subscription.unsubscribe();
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, router]);

  return null;
}
