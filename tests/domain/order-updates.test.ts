import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderStatus } from "@/domain/lifecycle";
import { statusChanges, watchOrders, type TrackedOrder } from "@/domain/order-updates";

const o = (order_id: string, status: OrderStatus, eta = 30): TrackedOrder => ({ order_id, status, eta_minutes_remaining: eta, restaurant_name: "R", total: 100 });

describe("statusChanges", () => {
  it("reports only orders that moved", () => {
    expect(statusChanges([o("a", "PLACED"), o("b", "PREPARING")], [o("a", "ACCEPTED"), o("b", "PREPARING", 12)])).toEqual([o("a", "ACCEPTED")]);
  });
  it("stays quiet about orders it sees for the first time", () => {
    expect(statusChanges([], [o("a", "PREPARING")])).toEqual([]);
    expect(statusChanges([o("a", "PLACED")], [o("new", "PLACED"), o("a", "PLACED")])).toEqual([]);
  });
  it("after a gap, reports the newest status once", () => {
    expect(statusChanges([o("a", "PLACED")], [o("a", "DELIVERED", 0)])).toEqual([o("a", "DELIVERED", 0)]);
  });
});

describe("watchOrders", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** Runs the watcher over scripted reads (the last one repeats) and collects what it sends. */
  async function watch(reads: (TrackedOrder[] | Error)[], maxMs = 60_000, abort = new AbortController()) {
    const load = vi.fn(async () => {
      const r = reads.length > 1 ? reads.shift()! : reads[0];
      if (r instanceof Error) throw r;
      return r;
    });
    const sent: string[][] = [];
    const run = (async () => {
      const it = watchOrders(load, { signal: abort.signal, intervalMs: 5_000, maxMs });
      let n = await it.next();
      for (; !n.done; n = await it.next()) sent.push(n.value.map((x) => x.status));
      return n.value;
    })();
    const settled = run.catch((e: Error) => e);
    return { load, sent, end: async (ms = 120_000) => (await vi.advanceTimersByTimeAsync(ms), settled) };
  }

  it("sends the first snapshot, then only changes, and ends once delivered", async () => {
    const w = await watch([[o("a", "PLACED")], [o("a", "PLACED")], [o("a", "ACCEPTED")], [o("a", "DELIVERED", 0)]]);
    expect(await w.end()).toBe("idle");
    expect(w.sent).toEqual([["PLACED"], ["ACCEPTED"], ["DELIVERED"]]);
    expect(w.load).toHaveBeenCalledTimes(4); // and no reads after the end
  });

  it("ends at once for a user with no orders", async () => {
    const w = await watch([[]]);
    expect(await w.end(0)).toBe("idle");
    expect(w.sent).toEqual([[]]);
  });

  it("notices an order cancelled from another client", async () => {
    const w = await watch([[o("a", "PLACED")], [o("a", "CANCELLED", 0)]]);
    expect(await w.end()).toBe("idle");
    expect(w.sent).toEqual([["PLACED"], ["CANCELLED"]]);
  });

  it("expires before the platform limit", async () => {
    const w = await watch([[o("a", "PREPARING")]], 20_000);
    expect(await w.end(20_000)).toBe("expired");
    expect(w.sent).toHaveLength(1);
  });

  it("stops reading the database when the browser leaves", async () => {
    const abort = new AbortController();
    const w = await watch([[o("a", "PREPARING")]], 60_000, abort);
    await vi.advanceTimersByTimeAsync(6_000);
    const reads = w.load.mock.calls.length;
    abort.abort();
    expect(await w.end()).toBe("gone");
    expect(w.load).toHaveBeenCalledTimes(reads);
  });

  it("survives a failed read, but gives up after three in a row", async () => {
    const down = new Error("db down");
    const ok = await watch([[o("a", "PLACED")], down, down, [o("a", "DELIVERED", 0)]]);
    expect(await ok.end()).toBe("idle");
    expect(await (await watch([down])).end()).toBe(down);
  });
});
