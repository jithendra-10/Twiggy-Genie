/** "Your usual" against the real database: only the user's own, uncancelled orders, re-checked for today's profile. */
import { afterAll, expect, it } from "vitest";
import { addToCartInput } from "@/contracts/inputs";
import { updateProfile } from "@/services/auth";
import { addToCart } from "@/services/cart";
import { placeOrder, previewOrder } from "@/services/checkout";
import { loadUser, type UserCtx } from "@/services/context";
import { orderMemory } from "@/services/memory";
import { cancelOrder } from "@/services/orders";
import { cleanup, makeUser } from "./helpers";

afterAll(cleanup);

async function order(user: UserCtx, ...items: [string, number][]) {
  for (const [dish_id, quantity] of items) await addToCart(user, addToCartInput.parse({ dish_id, quantity }));
  const { confirmation_id } = await previewOrder(user);
  return placeOrder(user, { confirmation_id });
}

// R001 Bengaluru (open): D0001 Mysore Masala Dosa ₹343, no allergens · D0010 Lemon Rice ₹228, peanut · D0005 Idli Sambar ₹286
it("remembers habits, forgets cancelled orders, and respects a new allergy or city", { timeout: 120_000 }, async () => {
  const [{ ctx: me }, { ctx: other }] = await Promise.all([makeUser({ diet: "veg" }), makeUser({ diet: "veg" })]);
  expect(await orderMemory(me)).toEqual({ orders_count: 0, usuals: [], last_order: null });

  await order(me, ["D0001", 2], ["D0010", 1]);
  const one = await orderMemory(me);
  expect(one.usuals).toEqual([]); // one order is not a habit
  expect(one.last_order).toMatchObject({ restaurant_id: "R001", times_ordered: 1, total: 914 });

  await order(me, ["D0001", 2], ["D0010", 1]);
  const cancelled = await order(me, ["D0005", 5]);
  await cancelOrder(me, cancelled.order_id);

  const usual = await orderMemory(me);
  expect(usual.orders_count).toBe(2);
  expect(usual.usuals).toHaveLength(1);
  expect(usual.usuals[0]).toMatchObject({ restaurant_id: "R001", times_ordered: 2, total: 914, unavailable: [] });
  expect(usual.usuals[0].items.map((i) => [i.dish_id, i.quantity]).sort()).toEqual([["D0001", 2], ["D0010", 1]]);
  expect((await orderMemory(other)).orders_count).toBe(0); // never another user's history

  await updateProfile(me.userId, { allergens: ["peanut"] });
  const safe = (await orderMemory(await loadUser(me.userId))).usuals[0];
  expect(safe.items.map((i) => i.dish_id)).toEqual(["D0001"]);
  expect(safe.total).toBe(686);
  expect(safe.unavailable).toEqual([{ name: expect.stringContaining("Lemon Rice"), reason: expect.stringContaining("peanut") }]);

  await updateProfile(me.userId, { city: "Mumbai" });
  const away = (await orderMemory(await loadUser(me.userId))).usuals[0];
  expect(away.items).toEqual([]);
  expect(away.unavailable).toHaveLength(2);
});
