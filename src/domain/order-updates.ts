/** Live tracking rules shared by the server stream and the chat UI. Pure: no I/O. */
import type { OrderStatus } from "./lifecycle";

export type TrackedOrder = { order_id: string; restaurant_name: string; status: OrderStatus; total: number; eta_minutes_remaining: number };

export const isActive = (o: { status: OrderStatus }) => o.status !== "DELIVERED" && o.status !== "CANCELLED";

/**
 * Orders whose status moved since the last snapshot. An order seen for the first time is only a starting point,
 * so opening the page does not replay old news. After a gap, only the newest status is reported.
 */
export function statusChanges(before: TrackedOrder[], after: TrackedOrder[]): TrackedOrder[] {
  const known = new Map(before.map((o) => [o.order_id, o.status]));
  return after.filter((o) => known.has(o.order_id) && known.get(o.order_id) !== o.status);
}

export type WatchOptions = { signal: AbortSignal; intervalMs: number; maxMs: number };

/**
 * Yields a snapshot at once and then only when something changed. Ends when nothing is on its way ("idle"),
 * when the caller goes away, or after maxMs, because a serverless function can't stay open forever
 * ("expired": the browser reconnects). One failed read is skipped; three in a row end it with the error.
 */
export async function* watchOrders<T extends TrackedOrder>(load: () => Promise<T[]>, { signal, intervalMs, maxMs }: WatchOptions): AsyncGenerator<T[], "idle" | "expired" | "gone"> {
  const deadline = Date.now() + maxMs;
  let sent = "";
  let failures = 0;
  while (!signal.aborted) {
    try {
      const orders = await load();
      failures = 0;
      const key = JSON.stringify(orders.map((o) => [o.order_id, o.status, o.eta_minutes_remaining]));
      if (key !== sent && !signal.aborted) {
        sent = key;
        yield orders;
      }
      if (!orders.some(isActive)) return "idle";
    } catch (e) {
      if (++failures >= 3) throw e;
    }
    if (Date.now() + intervalMs > deadline) return "expired";
    await sleep(intervalMs, signal);
  }
  return "gone";
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish);
    if (signal.aborted) finish();
  });
}
