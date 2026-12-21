import { createHash, randomBytes } from "node:crypto";
import { allergenConflicts } from "./allergens";
import { dietAllows } from "./diet";
import type { DishFacts, RestaurantFacts, UserConstraints } from "./types";

export const HIGH_VALUE_THRESHOLD = Number(process.env.HIGH_VALUE_THRESHOLD ?? 2000);
export const CONFIRMATION_TTL_SECONDS = Number(process.env.CONFIRMATION_TTL_SECONDS ?? 600);
export const MAX_QUANTITY = 20;

export type UnsafeReason =
  | { code: "ALLERGEN_CONFLICT"; allergens: string[] }
  | { code: "DIET_CONFLICT"; diet: string; vegType: string; jainFriendly: boolean }
  | { code: "RESTAURANT_CLOSED" }
  | { code: "CITY_MISMATCH"; restaurantCity: string; userCity: string };

/**
 * Every reason this user must not get this dish. Empty array = safe.
 * Called on search, menu, add_to_cart, preview_order AND place_order.
 */
export function unsafeReasons(
  dish: DishFacts,
  restaurant: RestaurantFacts,
  user: UserConstraints,
  extraAvoid: readonly string[] = [],
): UnsafeReason[] {
  const reasons: UnsafeReason[] = [];
  const conflicts = allergenConflicts(dish.allergens, [...user.allergens, ...extraAvoid]);
  if (conflicts.length) reasons.push({ code: "ALLERGEN_CONFLICT", allergens: conflicts });
  if (!dietAllows(user.diet, dish)) {
    reasons.push({ code: "DIET_CONFLICT", diet: user.diet, vegType: dish.vegType, jainFriendly: dish.jainFriendly });
  }
  if (!restaurant.isOpen) reasons.push({ code: "RESTAURANT_CLOSED" });
  if (restaurant.city.toLowerCase() !== user.city.toLowerCase()) {
    reasons.push({ code: "CITY_MISMATCH", restaurantCity: restaurant.city, userCity: user.city });
  }
  return reasons;
}

export function describeReason(r: UnsafeReason): string {
  switch (r.code) {
    case "ALLERGEN_CONFLICT":
      return `contains ${r.allergens.join(", ")} (you avoid ${r.allergens.length > 1 ? "these" : "this"})`;
    case "DIET_CONFLICT":
      return `not suitable for a ${r.diet} diet (dish is ${r.vegType}${r.jainFriendly ? "" : ", not jain-friendly"})`;
    case "RESTAURANT_CLOSED":
      return "restaurant is closed";
    case "CITY_MISMATCH":
      return `restaurant is in ${r.restaurantCity}, you are in ${r.userCity}`;
  }
}

export function isHighValue(total: number): boolean {
  return total > HIGH_VALUE_THRESHOLD;
}

/** Canonical fingerprint of the cart; place_order fails if the cart changed after preview. */
export function cartHash(restaurantId: string, lines: readonly { dishId: string; quantity: number }[]): string {
  const canonical =
    restaurantId + "|" + [...lines].sort((a, b) => a.dishId.localeCompare(b.dishId)).map((l) => `${l.dishId}x${l.quantity}`).join(",");
  return createHash("sha256").update(canonical).digest("hex");
}

/** 128-bit random, URL-safe. Unguessable, so it can't be invented by a model. */
export function newConfirmationId(): string {
  return "cnf_" + randomBytes(16).toString("base64url");
}

export function sha256Hex(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}
