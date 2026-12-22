/**
 * Live order tracking (Server-Sent Events) for the signed-in user's latest orders.
 *   event: orders  data: [...]   first at once, then on every change, whichever client caused it
 *   event: done                  nothing is on its way: the browser should close, not reconnect
 */
import { watchOrders } from "@/domain/order-updates";
import { listOrders } from "@/services/orders";
import { handle, requireUser } from "../../_lib/http";

export const maxDuration = 300;
const OPEN_MS = 280_000; // end cleanly before the platform cuts us off; EventSource reconnects by itself
const CHECK_EVERY_MS = 5_000;
const LATEST = 3;

export const GET = handle(async (req: Request) => {
  const user = await requireUser(req);
  const gone = new AbortController();
  const signal = AbortSignal.any([req.signal, gone.signal]);
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(text));
      };
      send("retry: 2000\n\n");
      try {
        const updates = watchOrders(async () => (await listOrders(user, LATEST)).orders, { signal, intervalMs: CHECK_EVERY_MS, maxMs: OPEN_MS });
        let next = await updates.next();
        for (; !next.done; next = await updates.next()) send(`event: orders\ndata: ${JSON.stringify(next.value)}\n\n`);
        if (next.value === "idle") send("event: done\ndata: {}\n\n");
      } catch (e) {
        console.error("[orders/events]", e); // the browser reconnects
      }
      if (!gone.signal.aborted) controller.close();
    },
    cancel: () => gone.abort(),
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  });
});
