import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { dishes, orders, restaurants } from "@/db/schema";
import { describeReason, unsafeReasons } from "@/domain/guardrails";
import { deriveUsuals, type Usual } from "@/domain/memory";
import type { UserCtx } from "./context";
import { dishFacts, restaurantFacts } from "./dto";

const ORDERS_REMEMBERED = 30;

/**
 * What this user usually orders, and their last order, with today's names and prices.
 * Every dish is checked again: the profile may have changed or the restaurant may be closed.
 * Read-only: ordering it still goes through add_to_cart, preview_order and the user's yes.
 */
export async function orderMemory(user: UserCtx) {
  const db = getDb();
  const rows = await db
    .select({ restaurantId: orders.restaurantId, items: orders.items })
    .from(orders)
    .where(and(eq(orders.userId, user.userId), isNull(orders.cancelledAt)))
    .orderBy(desc(orders.placedAt))
    .limit(ORDERS_REMEMBERED);
  if (!rows.length) return { orders_count: 0, usuals: [], last_order: null };

  const past = rows.map((r) => ({ restaurantId: r.restaurantId, items: r.items.map((i) => ({ dishId: i.dishId, quantity: i.quantity })) }));
  const usuals = deriveUsuals(past);
  const last: Usual = { ...past[0], timesOrdered: past.filter((p) => p.restaurantId === past[0].restaurantId).length };

  const ids = [...new Set([...usuals, last].flatMap((u) => u.items.map((i) => i.dishId)))];
  const catalogue = await db
    .select({ d: dishes, r: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(inArray(dishes.id, ids));
  const byId = new Map(catalogue.map((c) => [c.d.id, c]));

  const view = (u: Usual) => {
    const items = [];
    const unavailable = [];
    for (const { dishId, quantity } of u.items) {
      const { d, r } = byId.get(dishId)!; // orders only ever contain catalogue dishes
      const reasons = unsafeReasons(dishFacts(d), restaurantFacts(r), { diet: user.diet, allergens: user.allergens, city: user.city });
      if (reasons.length) unavailable.push({ name: d.name, reason: reasons.map(describeReason).join("; ") });
      else items.push({ dish_id: d.id, name: d.name, quantity, price: d.price, line_total: d.price * quantity });
    }
    const { r } = byId.get(u.items[0].dishId)!;
    return {
      restaurant_id: r.id,
      restaurant: r.name,
      cuisine: r.cuisine,
      times_ordered: u.timesOrdered,
      items,
      total: items.reduce((s, i) => s + i.line_total, 0),
      unavailable,
    };
  };
  return { orders_count: rows.length, usuals: usuals.map(view), last_order: view(last) };
}
export type OrderMemory = Awaited<ReturnType<typeof orderMemory>>;
