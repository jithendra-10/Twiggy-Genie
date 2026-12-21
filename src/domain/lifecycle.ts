/**
 * Order-status simulator, computed lazily from time (no background worker).
 *
 * Simulated minutes since placing (scaled by SIM_SPEED):
 *   0            PLACED
 *   0.5          ACCEPTED
 *   1            PREPARING
 *   1 + prep     OUT_FOR_DELIVERY
 *   max(eta, 2 + prep)  DELIVERED
 * Cancelling freezes the timeline at CANCELLED.
 */

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number] | "CANCELLED";

export type OrderTiming = {
  placedAt: Date;
  prepMinutes: number;
  etaMinutes: number;
  cancelledAt: Date | null;
};

export type StatusEvent = { status: OrderStatus; at: Date };

/** Simulated minute at which each status is reached. */
export function statusThresholds(prepMinutes: number, etaMinutes: number): [OrderStatus, number][] {
  const outAt = 1 + prepMinutes;
  const deliveredAt = Math.max(etaMinutes, outAt + 1);
  return [
    ["PLACED", 0],
    ["ACCEPTED", 0.5],
    ["PREPARING", 1],
    ["OUT_FOR_DELIVERY", outAt],
    ["DELIVERED", deliveredAt],
  ];
}

export function orderTimeline(order: OrderTiming, now: Date, simSpeed = 1): {
  status: OrderStatus;
  history: StatusEvent[];
  etaMinutesRemaining: number;
} {
  const speed = simSpeed > 0 ? simSpeed : 1;
  const end = order.cancelledAt && order.cancelledAt < now ? order.cancelledAt : now;
  const elapsedSim = ((end.getTime() - order.placedAt.getTime()) / 60_000) * speed;

  const history: StatusEvent[] = [];
  for (const [status, minute] of statusThresholds(order.prepMinutes, order.etaMinutes)) {
    if (elapsedSim >= minute) {
      history.push({ status, at: new Date(order.placedAt.getTime() + (minute / speed) * 60_000) });
    }
  }
  if (history.length === 0) history.push({ status: "PLACED", at: order.placedAt });

  if (order.cancelledAt && order.cancelledAt <= now) {
    history.push({ status: "CANCELLED", at: order.cancelledAt });
    return { status: "CANCELLED", history, etaMinutesRemaining: 0 };
  }

  const status = history[history.length - 1].status;
  const deliveredAt = statusThresholds(order.prepMinutes, order.etaMinutes)[4][1];
  const etaMinutesRemaining = status === "DELIVERED" ? 0 : Math.max(0, Math.ceil(deliveredAt - elapsedSim));
  return { status, history, etaMinutesRemaining };
}

/** Cancel is allowed only before the kitchen starts cooking. */
export function canCancel(status: OrderStatus): boolean {
  return status === "PLACED" || status === "ACCEPTED";
}
