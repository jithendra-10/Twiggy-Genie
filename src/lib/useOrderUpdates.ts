"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { statusChanges, type TrackedOrder } from "@/domain/order-updates";

/** A status change to show in the chat, after the message that was last when it arrived. */
export type OrderNotice = TrackedOrder & { afterMessage: number };

/**
 * Latest orders, pushed by /api/orders/events, plus a notice for every status change.
 * Notices are display only: they are not chat messages, so the model never sees them and
 * they can't get between a preview and the user's yes.
 */
export function useOrderUpdates(refreshKey: number, messageCount: number) {
  const [orders, setOrders] = useState<TrackedOrder[]>([]);
  const [notices, setNotices] = useState<OrderNotice[]>([]);
  const known = useRef<TrackedOrder[]>([]);

  const receive = useEffectEvent((next: TrackedOrder[]) => {
    const changed = statusChanges(known.current, next);
    known.current = next;
    setOrders(next);
    if (changed.length) setNotices((n) => [...n, ...changed.map((o) => ({ ...o, afterMessage: messageCount }))]);
  });

  useEffect(() => {
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const close = () => {
      clearTimeout(retry);
      source?.close();
      source = undefined;
    };
    const open = () => {
      close();
      if (document.hidden) return; // no server time spent on a tab nobody sees; reopening catches up
      const s = (source = new EventSource("/api/orders/events"));
      s.addEventListener("orders", (e) => receive(JSON.parse(e.data)));
      s.addEventListener("done", close);
      // EventSource reconnects after a dropped connection, but gives up on an HTTP error. Try that later.
      s.onerror = () => {
        if (s.readyState === EventSource.CLOSED) retry = setTimeout(open, 10_000);
      };
    };
    open();
    document.addEventListener("visibilitychange", open);
    return () => {
      document.removeEventListener("visibilitychange", open);
      close();
    };
  }, [refreshKey]);

  return { orders, notices };
}
