"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { createQuietChannel, createSyncController, createVisibilityGate, isBusy } from "@/lib/live-sync";

// every user table the app shows; each has a user_id column (profiles: user_id is its key)
const TABLES = ["transactions", "debts", "debt_events", "categories", "recurring_items", "profiles"] as const;
// Wallets (0007), cards (0008) and Chờ xác nhận (0015) live on their own channel: if their tables are not published yet only
// that channel fails, quietly, and the main one is untouched.
const WALLET_TABLES = ["wallets", "savings_moves", "cards", "bank_pending"] as const;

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
    const gate = createVisibilityGate({
      controller,
      isHidden: () => document.visibilityState === "hidden",
    });
    let cancelled = false;
    let connectedBefore = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let walletChannel: ReturnType<typeof createQuietChannel> | null = null;

    void (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return; // not signed in: do nothing
      supabase.realtime.setAuth(data.session.access_token);

      const ch = supabase.channel(`live-sync:${userId}:${++mountSeq}`);
      const notify = () => gate.event();
      for (const table of TABLES) {
        for (const event of ["INSERT", "UPDATE"] as const) {
          ch.on("postgres_changes", { event, schema: "public", table, filter: `user_id=eq.${userId}` }, notify);
        }
        // DELETE can never match a column filter (default replica identity: old record is the PK only),
        // so it is unfiltered; any delete just triggers one harmless debounced refresh. See migration 0006.
        ch.on("postgres_changes", { event: "DELETE", schema: "public", table }, notify);
      }
      ch.subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (connectedBefore) gate.reconnect(); // re-connect: catch up on missed events
        connectedBefore = true;
      });
      channel = ch;

      let walletSeq = 0;
      walletChannel = createQuietChannel({
        open: (onStatus) => {
          const wc = supabase.channel(`live-sync-wallets:${userId}:${mountSeq}:${++walletSeq}`);
          const wnotify = () => gate.event();
          for (const table of WALLET_TABLES) {
            for (const event of ["INSERT", "UPDATE"] as const) {
              wc.on("postgres_changes", { event, schema: "public", table, filter: `user_id=eq.${userId}` }, wnotify);
            }
            wc.on("postgres_changes", { event: "DELETE", schema: "public", table }, wnotify);
          }
          wc.subscribe(onStatus);
          return { close: () => void supabase.removeChannel(wc) };
        },
        onSubscribed: ({ reconnect }) => {
          if (reconnect) gate.reconnect();
        },
      });
      walletChannel.start();
    })();

    // follow token refreshes so the socket keeps authorising as this user
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) supabase.realtime.setAuth(session.access_token);
    });

    const onVisibility = () => gate.visibilityChange();
    const onOnline = () => gate.online();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);

    return () => {
      cancelled = true;
      controller.dispose();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onOnline);
      sub.subscription.unsubscribe();
      walletChannel?.dispose();
      if (channel) void supabase.removeChannel(channel);
    };
  }, [userId, router]);

  return null;
}
