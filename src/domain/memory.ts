/**
 * "Your usual", worked out from past orders. Nothing is stored for this: the order history is the memory,
 * so it can't drift from what really happened and no model writes to it.
 */
export type PastOrder = { restaurantId: string; items: { dishId: string; quantity: number }[] };
export type Usual = { restaurantId: string; timesOrdered: number; items: { dishId: string; quantity: number }[] };

/** One order is not a habit. */
export const MIN_ORDERS_FOR_USUAL = 2;

/** The most frequent value; on a tie, the one seen first (orders come newest first). */
function mostCommon(values: number[]): number {
  const count = (v: number) => values.filter((x) => x === v).length;
  return values.reduce((best, v) => (count(v) > count(best) ? v : best));
}

/** `orders` must be newest first. Returns the most-ordered restaurants, each with the dishes usually ordered there. */
export function deriveUsuals(orders: PastOrder[], max = 3): Usual[] {
  const byRestaurant = new Map<string, PastOrder[]>();
  for (const o of orders) byRestaurant.set(o.restaurantId, [...(byRestaurant.get(o.restaurantId) ?? []), o]);

  return [...byRestaurant]
    .filter(([, past]) => past.length >= MIN_ORDERS_FOR_USUAL)
    .sort(([, a], [, b]) => b.length - a.length) // stable: on a tie, the more recent restaurant stays first
    .slice(0, max)
    .map(([restaurantId, past]) => {
      const quantities = new Map<string, number[]>();
      for (const o of past) for (const i of o.items) quantities.set(i.dishId, [...(quantities.get(i.dishId) ?? []), i.quantity]);
      // Usual = in more than half of the orders there. No such dish? Then the latest order.
      const regular = [...quantities].filter(([, q]) => q.length > past.length / 2).map(([dishId, q]) => ({ dishId, quantity: mostCommon(q) }));
      return { restaurantId, timesOrdered: past.length, items: regular.length ? regular : past[0].items };
    });
}
