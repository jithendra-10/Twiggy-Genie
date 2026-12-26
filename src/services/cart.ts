import { and, eq, notInArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { cartItems, carts, dishes, restaurants } from "@/db/schema";
import { uncheckedAllergensNote } from "@/domain/allergens";
import { DomainError } from "@/domain/errors";
import { travelMinutes, orderPrepMinutes } from "@/domain/eta";
import { describeReason, isHighValue, unsafeReasons, type UnsafeReason } from "@/domain/guardrails";
import type { AddToCartInput } from "@/contracts/inputs";
import type { UserCtx } from "./context";
import { effectiveAvoid } from "./catalog";
import { dishFacts, restaurantDto, restaurantFacts } from "./dto";

/** Raw cart rows for this user (dish + restaurant joined). */
export async function loadCartLines(userId: string) {
  return getDb()
    .select({ item: cartItems, d: dishes, r: restaurants })
    .from(cartItems)
    .innerJoin(dishes, eq(cartItems.dishId, dishes.id))
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(cartItems.userId, userId))
    .orderBy(dishes.id);
}

/** extraAvoid: allergens named only in this request, so a warning about them is not lost. */
export async function viewCart(user: UserCtx, extraAvoid: readonly string[] = []) {
  const lines = await loadCartLines(user.userId);
  if (lines.length === 0) {
    return { restaurant: null, items: [], subtotal: 0, total: 0, eta_minutes: null, budget: user.budget, warnings: [] as string[] };
  }
  const r = lines[0].r;
  const items = lines.map(({ item, d }) => ({
    dish_id: d.id,
    name: d.name,
    unit_price: d.price,
    quantity: item.quantity,
    line_total: d.price * item.quantity,
    veg_type: d.vegType,
    allergens: d.allergens,
  }));
  const subtotal = items.reduce((s, i) => s + i.line_total, 0);
  const eta = orderPrepMinutes(lines.map((l) => l.d.prepMinutes)) + travelMinutes(r, user);

  // The profile may have changed since items were added: re-check and warn.
  const warnings: string[] = [];
  const unchecked = uncheckedAllergensNote([...user.allergens, ...extraAvoid]);
  if (unchecked) warnings.push(unchecked);
  for (const { d } of lines) {
    const reasons = unsafeReasons(dishFacts(d), restaurantFacts(r), { diet: user.diet, allergens: user.allergens, city: user.city });
    if (reasons.length) warnings.push(`${d.name} (${d.id}): ${reasons.map(describeReason).join("; ")}`);
  }
  if (subtotal > user.budget) warnings.push(`Total ₹${subtotal} is over the user's budget of ₹${user.budget}.`);
  if (isHighValue(subtotal)) warnings.push(`Total ₹${subtotal} is above ₹2,000: the user must confirm this amount again before ordering.`);

  return {
    restaurant: restaurantDto(r),
    items,
    subtotal,
    total: subtotal, // no fees or taxes in this build
    eta_minutes: eta,
    budget: user.budget,
    warnings,
  };
}

function reasonToError(reasons: UnsafeReason[], dishName: string): DomainError {
  const first = reasons[0];
  const text = reasons.map(describeReason).join("; ");
  return new DomainError(first.code, `Cannot add ${dishName}: ${text}.`, { reasons });
}

/**
 * Set the quantity of one dish in the cart (0 removes it).
 * Guardrails run here, in code, for every caller (Genie, Claude Desktop, REST).
 */
export async function addToCart(user: UserCtx, input: AddToCartInput) {
  const db = getDb();
  const dishId = input.dish_id.toUpperCase();
  const [row] = await db
    .select({ d: dishes, r: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(eq(dishes.id, dishId))
    .limit(1);
  if (!row) throw new DomainError("NOT_FOUND", `No dish with id ${input.dish_id}`);
  const { d, r } = row;
  const quantity = input.quantity ?? 1;

  if (quantity === 0) {
    await db.delete(cartItems).where(and(eq(cartItems.userId, user.userId), eq(cartItems.dishId, d.id)));
    const left = await loadCartLines(user.userId);
    if (left.length === 0) await db.update(carts).set({ restaurantId: null, updatedAt: new Date() }).where(eq(carts.userId, user.userId));
    return viewCart(user);
  }

  const reasons = unsafeReasons(dishFacts(d), restaurantFacts(r), {
    diet: user.diet,
    allergens: effectiveAvoid(user, input.avoid_allergens),
    city: user.city,
  });
  if (reasons.length) throw reasonToError(reasons, `${d.name} (${d.id})`);

  const current = await loadCartLines(user.userId);
  const otherRestaurant = current.find((l) => l.r.id !== r.id);
  if (otherRestaurant && !input.replace_cart) {
    throw new DomainError(
      "CART_RESTAURANT_CONFLICT",
      `The cart has items from ${otherRestaurant.r.name} (${otherRestaurant.r.id}). A cart holds one restaurant. Ask the user before calling again with replace_cart=true.`,
      { cart_restaurant_id: otherRestaurant.r.id },
    );
  }

  await db.batch([
    // Keeps the invariant "a cart holds one restaurant": drops lines from any other restaurant
    // (only reachable here with replace_cart=true; a no-op otherwise).
    db
      .delete(cartItems)
      .where(
        and(
          eq(cartItems.userId, user.userId),
          notInArray(cartItems.dishId, db.select({ id: dishes.id }).from(dishes).where(eq(dishes.restaurantId, r.id))),
        ),
      ),
    db
      .insert(carts)
      .values({ userId: user.userId, restaurantId: r.id })
      .onConflictDoUpdate({ target: carts.userId, set: { restaurantId: r.id, updatedAt: new Date() } }),
    db
      .insert(cartItems)
      .values({ userId: user.userId, dishId: d.id, quantity })
      .onConflictDoUpdate({ target: [cartItems.userId, cartItems.dishId], set: { quantity } }),
  ]);
  return viewCart(user, input.avoid_allergens);
}

export async function clearCart(userId: string) {
  const db = getDb();
  await db.batch([
    db.delete(cartItems).where(eq(cartItems.userId, userId)),
    db.update(carts).set({ restaurantId: null, updatedAt: new Date() }).where(eq(carts.userId, userId)),
  ]);
}
