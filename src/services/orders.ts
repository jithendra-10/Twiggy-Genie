import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orders, restaurants } from "@/db/schema";
import { DomainError } from "@/domain/errors";
import { orderTimeline } from "@/domain/lifecycle";
import type { UserCtx } from "./context";

export const SIM_SPEED = Number(process.env.SIM_SPEED ?? 1) || 1;

type OrderRow = typeof orders.$inferSelect;

function orderView(o: OrderRow, restaurantName: string, now = new Date()) {
  const t = orderTimeline(
    { placedAt: o.placedAt, prepMinutes: o.prepMinutes, etaMinutes: o.etaMinutes, cancelledAt: o.cancelledAt },
    now,
    SIM_SPEED,
  );
  return {
    order_id: o.id,
    restaurant_id: o.restaurantId,
    restaurant_name: restaurantName,
    status: t.status,
    status_history: t.history.map((h) => ({ status: h.status, at: h.at.toISOString() })),
    eta_minutes_remaining: t.etaMinutesRemaining,
    items: o.items.map((i) => ({ dish_id: i.dishId, name: i.name, quantity: i.quantity, line_total: i.lineTotal })),
    total: o.total,
    placed_at: o.placedAt.toISOString(),
    delivery_address: o.deliveryAddress.text,
  };
}
export type OrderView = ReturnType<typeof orderView>;

// The simulator reads the database clock, the same clock that stamped placed_at.
const dbNow = sql<string>`now()`;

/** Always scoped by user: another user's order id looks like a missing one. */
async function findOrder(userId: string, orderId?: string) {
  const base = getDb()
    .select({ o: orders, rName: restaurants.name, now: dbNow })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id));
  const [row] = orderId
    ? await base.where(and(eq(orders.id, orderId), eq(orders.userId, userId))).limit(1)
    : await base.where(eq(orders.userId, userId)).orderBy(desc(orders.placedAt)).limit(1);
  if (!row) throw new DomainError("NOT_FOUND", orderId ? `No order ${orderId} for this user` : "This user has no orders yet");
  return row;
}

export async function trackOrder(user: UserCtx, orderId?: string) {
  const { o, rName, now } = await findOrder(user.userId, orderId);
  return orderView(o, rName, new Date(now));
}

export async function listOrders(user: UserCtx, limit = 20) {
  const rows = await getDb()
    .select({ o: orders, rName: restaurants.name, now: dbNow })
    .from(orders)
    .innerJoin(restaurants, eq(orders.restaurantId, restaurants.id))
    .where(eq(orders.userId, user.userId))
    .orderBy(desc(orders.placedAt))
    .limit(limit);
  return { orders: rows.map(({ o, rName, now }) => orderView(o, rName, new Date(now))) };
}

/**
 * Cancel is allowed while PLACED or ACCEPTED, i.e. before PREPARING starts
 * (1 simulated minute after placing). The time check is inside the UPDATE,
 * so a cancel can't sneak in after cooking has started.
 */
export async function cancelOrder(user: UserCtx, orderId: string) {
  const { o, rName, now } = await findOrder(user.userId, orderId);
  const cutoffSeconds = 60 / SIM_SPEED;
  const updated = await getDb()
    .update(orders)
    .set({ cancelledAt: sql`now()` })
    .where(
      and(
        eq(orders.id, o.id),
        eq(orders.userId, user.userId),
        isNull(orders.cancelledAt),
        sql`${orders.placedAt} > now() - make_interval(secs => ${cutoffSeconds})`,
      ),
    )
    .returning();
  if (!updated[0]) {
    const current = orderView(o, rName, new Date(now));
    throw new DomainError(
      "ORDER_NOT_CANCELLABLE",
      current.status === "CANCELLED"
        ? "This order is already cancelled."
        : `This order is ${current.status} and can no longer be cancelled (only PLACED or ACCEPTED orders can).`,
      { status: current.status },
    );
  }
  return orderView(updated[0], rName, updated[0].cancelledAt ?? new Date(now));
}
