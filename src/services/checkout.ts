/**
 * preview_order -> (human says yes) -> place_order(confirmation_id)
 *
 * The confirmation id is the guarantee that a human saw exactly this cart and
 * total. It lives in the database, not in the prompt, so no model output, and
 * no injected restaurant text, can fake it:
 *   - 128-bit random, so it can't be guessed or invented
 *   - bound to one user and to a hash of the cart
 *   - expires after CONFIRMATION_TTL_SECONDS (10 min)
 *   - single use: consumed atomically in the same SQL statement that creates the order
 *
 * All time comparisons use the database clock (now()), never the app server's,
 * so a skewed server clock can't make an expired id look valid.
 */
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orderPreviews, type DeliveryAddress, type OrderLine } from "@/db/schema";
import { uncheckedAllergensNote } from "@/domain/allergens";
import { DomainError } from "@/domain/errors";
import {
  CONFIRMATION_TTL_SECONDS,
  HIGH_VALUE_THRESHOLD,
  cartHash,
  describeReason,
  isHighValue,
  newConfirmationId,
  unsafeReasons,
} from "@/domain/guardrails";
import { orderPrepMinutes, travelMinutes } from "@/domain/eta";
import type { PlaceOrderInput } from "@/contracts/inputs";
import type { UserCtx } from "./context";
import { clearCart, loadCartLines } from "./cart";
import { dishFacts, restaurantDto, restaurantFacts } from "./dto";

type CartLines = Awaited<ReturnType<typeof loadCartLines>>;

/** Every line must still be safe and orderable right now. Throws on the first problem. */
function assertCartSafe(user: UserCtx, lines: CartLines) {
  for (const { d, r } of lines) {
    const reasons = unsafeReasons(dishFacts(d), restaurantFacts(r), {
      diet: user.diet,
      allergens: user.allergens,
      city: user.city,
    });
    if (reasons.length) {
      throw new DomainError(reasons[0].code, `${d.name} (${d.id}) can't be ordered: ${reasons.map(describeReason).join("; ")}. Remove it from the cart.`, {
        dish_id: d.id,
        reasons,
      });
    }
  }
}

function hashOf(lines: CartLines): string {
  return cartHash(lines[0]?.r.id ?? "", lines.map((l) => ({ dishId: l.d.id, quantity: l.item.quantity })));
}

export async function previewOrder(user: UserCtx) {
  const db = getDb();
  const lines = await loadCartLines(user.userId);
  if (lines.length === 0) throw new DomainError("CART_EMPTY", "The cart is empty. Add dishes before previewing.");
  assertCartSafe(user, lines);

  const r = lines[0].r;
  const items: OrderLine[] = lines.map(({ item, d }) => ({
    dishId: d.id,
    name: d.name,
    unitPrice: d.price,
    quantity: item.quantity,
    lineTotal: d.price * item.quantity,
  }));
  const total = items.reduce((s, i) => s + i.lineTotal, 0);
  const prep = orderPrepMinutes(lines.map((l) => l.d.prepMinutes));
  const eta = prep + travelMinutes(r, user);
  const address: DeliveryAddress = { text: user.addressText, city: user.city, lat: user.lat, lng: user.lng };
  const highValue = isHighValue(total);
  const id = newConfirmationId();

  const [, inserted] = await db.batch([
    // Only the newest preview is valid: retire older unused ones.
    db
      .update(orderPreviews)
      .set({ expiresAt: sql`now()` })
      .where(and(eq(orderPreviews.userId, user.userId), isNull(orderPreviews.usedAt), gt(orderPreviews.expiresAt, sql`now()`))),
    db.insert(orderPreviews).values({
      id,
      userId: user.userId,
      restaurantId: r.id,
      cartHash: hashOf(lines),
      items,
      total,
      etaMinutes: eta,
      prepMinutes: prep,
      deliveryAddress: address,
      highValue,
      expiresAt: sql`now() + make_interval(secs => ${CONFIRMATION_TTL_SECONDS})`,
    }).returning({ expiresAt: orderPreviews.expiresAt }),
  ]);
  const expiresAt = inserted[0].expiresAt;

  const overBudget = total > user.budget;
  const lineText = items.map((i) => `${i.quantity} x ${i.name} (₹${i.lineTotal})`).join(", ");
  let message = `Order from ${r.name}: ${lineText}. Total ₹${total}, arriving in about ${eta} min at ${address.text}.`;
  if (overBudget) message += ` This is over your ₹${user.budget} budget.`;
  const unchecked = uncheckedAllergensNote(user.allergens);
  if (unchecked) message += ` ${unchecked}`;
  message += highValue
    ? ` The total is above ₹${HIGH_VALUE_THRESHOLD}, so please confirm the amount ₹${total} explicitly.`
    : ` Reply yes to place it.`;

  return {
    confirmation_id: id,
    expires_at: expiresAt.toISOString(),
    restaurant: restaurantDto(r),
    items: items.map((i) => ({ dish_id: i.dishId, name: i.name, unit_price: i.unitPrice, quantity: i.quantity, line_total: i.lineTotal })),
    total,
    eta_minutes: eta,
    delivery_address: address.text,
    budget: user.budget,
    over_budget: overBudget,
    requires_high_value_confirmation: highValue,
    message_for_user: message,
  };
}

/** Explain why a confirmation id can't be used (called only on the failure path). */
async function diagnose(userId: string, confirmationId: string): Promise<DomainError> {
  const [p] = await getDb()
    .select({ usedAt: orderPreviews.usedAt, expired: sql<boolean>`${orderPreviews.expiresAt} <= now()` })
    .from(orderPreviews)
    .where(and(eq(orderPreviews.id, confirmationId), eq(orderPreviews.userId, userId)))
    .limit(1);
  // Another user's id looks exactly like a non-existent one: no information leak.
  if (!p) return new DomainError("CONFIRMATION_INVALID", "Unknown confirmation id. Call preview_order and get the user's yes first.");
  if (p.usedAt) return new DomainError("CONFIRMATION_USED", "This confirmation id was already used. Each preview can place one order.");
  if (p.expired)
    return new DomainError("CONFIRMATION_EXPIRED", "This confirmation id has expired (or a newer preview replaced it). Call preview_order again.");
  return new DomainError("CONFIRMATION_INVALID", "Confirmation id could not be used. Call preview_order again.");
}

export async function placeOrder(user: UserCtx, input: PlaceOrderInput) {
  const db = getDb();
  const confirmationId = input.confirmation_id.trim();

  const [p] = await db
    .select()
    .from(orderPreviews)
    .where(
      and(
        eq(orderPreviews.id, confirmationId),
        eq(orderPreviews.userId, user.userId),
        isNull(orderPreviews.usedAt),
        gt(orderPreviews.expiresAt, sql`now()`),
      ),
    )
    .limit(1);
  if (!p) throw await diagnose(user.userId, confirmationId);

  if (p.highValue && input.confirm_high_value_total !== p.total) {
    throw new DomainError(
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
      `This order is ₹${p.total}, above ₹${HIGH_VALUE_THRESHOLD}. Ask the user to confirm this exact amount, then call place_order with confirm_high_value_total=${p.total}.`,
      { total: p.total },
    );
  }

  const lines = await loadCartLines(user.userId);
  if (lines.length === 0 || hashOf(lines) !== p.cartHash) {
    throw new DomainError("CART_CHANGED_SINCE_PREVIEW", "The cart changed after the preview. Call preview_order again and show the user the new preview.");
  }
  assertCartSafe(user, lines); // restaurant may have closed, profile may have changed

  // Consume the confirmation and create the order in ONE statement: either both happen or neither.
  const result = await db.execute<{ id: string; placed_at: string }>(sql`
    WITH consumed AS (
      UPDATE order_previews
         SET used_at = now()
       WHERE id = ${p.id}
         AND user_id = ${user.userId}
         AND used_at IS NULL
         AND expires_at > now()
      RETURNING *
    )
    INSERT INTO orders (user_id, restaurant_id, preview_id, items, total, eta_minutes, prep_minutes, delivery_address)
    SELECT user_id, restaurant_id, id, items, total, eta_minutes, prep_minutes, delivery_address
      FROM consumed
    RETURNING id, placed_at
  `);
  const created = result.rows[0];
  if (!created) throw await diagnose(user.userId, confirmationId); // lost a race with a concurrent place_order

  await clearCart(user.userId);
  return {
    order_id: created.id,
    status: "PLACED" as const,
    total: p.total,
    eta_minutes: p.etaMinutes,
    placed_at: new Date(created.placed_at).toISOString(),
    items: p.items.map((i) => ({ dish_id: i.dishId, name: i.name, quantity: i.quantity, line_total: i.lineTotal })),
    delivery_address: p.deliveryAddress.text,
  };
}

/** Latest preview (for Genie's "is there a pending preview?" gate). */
export async function latestOpenPreview(userId: string) {
  const [p] = await getDb()
    .select()
    .from(orderPreviews)
    .where(and(eq(orderPreviews.userId, userId), isNull(orderPreviews.usedAt), gt(orderPreviews.expiresAt, sql`now()`)))
    .orderBy(desc(orderPreviews.createdAt))
    .limit(1);
  return p ?? null;
}
