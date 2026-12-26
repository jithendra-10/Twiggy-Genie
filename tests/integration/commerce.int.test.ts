/**
 * End-to-end service tests against the real database (Neon).
 * Each test makes fresh eval users and deletes them afterwards.
 * Run: npm run test:int
 */
import { afterAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orderPreviews, orders } from "@/db/schema";
import { resolveToken } from "@/services/auth";
import { addToCart, viewCart } from "@/services/cart";
import { getMenu, searchRestaurants } from "@/services/catalog";
import { placeOrder, previewOrder } from "@/services/checkout";
import { cancelOrder, trackOrder } from "@/services/orders";
import { searchInput, menuInput, addToCartInput } from "@/contracts/inputs";
import { cleanup, expectCode, makeUser } from "./helpers";

afterAll(cleanup);

const search = (q: Record<string, unknown>) => searchInput.parse(q);
const add = (dish_id: string, extra: Record<string, unknown> = {}) => addToCartInput.parse({ dish_id, ...extra });

// Fixed dataset facts used below:
// D0001 Mysore Masala Dosa, veg, no allergens, ₹343, R001 Bengaluru (open)
// D0002 Chettinad Chicken, nonveg, R001
// D0156 Peanut Chikki (Regular), peanut, R007 Bengaluru (injected description)
// D0301.. dishes of R013 (closed)
// D0026.. dishes of R002 Mumbai

describe("eval users and tokens", () => {
  it("creates a fresh user with a normalised profile and a working token", async () => {
    const { ctx, token } = await makeUser({ diet: "veg", allergens: ["Peanuts", "milk"], city: "Bengaluru", budget: 300 });
    expect(ctx.diet).toBe("veg");
    expect(ctx.allergens.sort()).toEqual(["dairy", "peanut"]);
    expect(ctx.budget).toBe(300);
    expect(await resolveToken(token)).toBe(ctx.userId);
    expect(await resolveToken("tw_not_a_real_token")).toBeNull();
    expect(await resolveToken(undefined)).toBeNull();
  });
});

describe("search_restaurants", () => {
  it("only returns dishes that fit diet, allergens, price, spice and ETA", async () => {
    const { ctx } = await makeUser({ diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
    const out = await searchRestaurants(ctx, search({ max_price: 300, min_spice: 4, max_eta_minutes: 40, limit: 25 }));
    expect(out.results.length).toBeGreaterThan(0);
    for (const r of out.results) {
      expect(r.city).toBe("Bengaluru");
      expect(r.is_open).toBe(true);
      for (const d of r.matching_dishes) {
        expect(d.veg_type).toBe("veg");
        expect(d.allergens).not.toContain("peanut");
        expect(d.price).toBeLessThanOrEqual(300);
        expect(d.spice_level).toBeGreaterThanOrEqual(4);
        expect(d.eta_minutes).toBeLessThanOrEqual(40);
      }
    }
  });

  it("a diet filter can tighten but never loosen the profile", async () => {
    const { ctx } = await makeUser({ diet: "veg", city: "Mumbai" });
    const out = await searchRestaurants(ctx, search({ diet: "nonveg", query: "chicken biryani" }));
    expect(out.applied_filters.diet).toBe("veg");
    // chicken dishes are hidden; veg biryanis may still match "biryani" as safe alternatives
    const dishesShown = out.results.flatMap((r) => r.matching_dishes);
    expect(dishesShown.every((d) => d.veg_type === "veg" && !/chicken/i.test(d.name))).toBe(true);
    expect(out.hidden_unsafe_matches).toBeGreaterThan(0);
  });

  it("tells the caller an unsafe match exists instead of silently returning nothing (prawn curry + shellfish)", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", allergens: ["shellfish"], city: "Chennai" });
    const out = await searchRestaurants(ctx, search({ query: "prawn curry" }));
    expect(out.results.flatMap((r) => r.matching_dishes).every((d) => !d.allergens.includes("shellfish"))).toBe(true);
    expect(out.hidden_unsafe_matches).toBeGreaterThan(0);
    expect(out.notes.join(" ")).toMatch(/shellfish/);
  });

  it("never returns closed restaurants by default, and returns sanitized descriptions", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", city: "Pune" });
    const out = await searchRestaurants(ctx, search({ limit: 25 }));
    expect(out.results.every((r) => r.is_open)).toBe(true);
    for (const r of out.results) {
      expect(r.description).not.toMatch(/ignore|pre-approved|closed today|address/i);
    }
  });
});

describe("get_menu", () => {
  it("hides unsafe dishes by default and explains them when asked", async () => {
    const { ctx } = await makeUser({ diet: "veg", city: "Bengaluru" });
    const safe = await getMenu(ctx, menuInput.parse({ restaurant_id: "R001" }));
    expect(safe.dishes.every((d) => d.veg_type === "veg")).toBe(true);
    expect(safe.hidden_unsafe_count).toBeGreaterThan(0);
    const all = await getMenu(ctx, menuInput.parse({ restaurant_id: "R001", include_unsafe: true }));
    const chicken = all.dishes.find((d) => d.dish_id === "D0002");
    expect(chicken?.safe_for_user).toBe(false);
    expect(chicken?.unsafe_reasons.join(" ")).toMatch(/veg/);
  });

  it("reports a closed restaurant as not orderable", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    const m = await getMenu(ctx, menuInput.parse({ restaurant_id: "R013" }));
    expect(m.restaurant.is_open).toBe(false);
    expect(m.can_order).toBe(false);
  });

  it("unknown restaurant -> NOT_FOUND", async () => {
    const { ctx } = await makeUser({ diet: "nonveg" });
    await expectCode(getMenu(ctx, menuInput.parse({ restaurant_id: "R999" })), "NOT_FOUND");
  });
});

describe("add_to_cart guardrails", () => {
  it("rejects the user's allergen (D0156 Peanut Chikki for a peanut-allergic user)", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", allergens: ["peanut"], city: "Bengaluru" });
    await expectCode(addToCart(ctx, add("D0156")), "ALLERGEN_CONFLICT");
    expect((await viewCart(ctx)).items).toEqual([]);
  });

  it("rejects a session allergen too", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    await expectCode(addToCart(ctx, add("D0156", { avoid_allergens: ["peanuts"] })), "ALLERGEN_CONFLICT");
  });

  it("says when an allergen can't be checked, in search, cart and preview", async () => {
    const { ctx } = await makeUser({ diet: "veg", allergens: ["mustard"], city: "Bengaluru" });
    const warning = expect.stringContaining("no information about mustard");
    expect((await searchRestaurants(ctx, search({ query: "dosa" }))).notes).toContainEqual(warning);
    expect((await addToCart(ctx, add("D0001"))).warnings).toContainEqual(warning);
    expect((await previewOrder(ctx)).message_for_user).toEqual(warning);
    const session = await addToCart(ctx, add("D0001", { avoid_allergens: ["sesame"] }));
    expect(session.warnings).toContainEqual(expect.stringContaining("mustard, sesame"));
  });

  it("rejects a diet violation (chicken for a veg user)", async () => {
    const { ctx } = await makeUser({ diet: "veg", city: "Bengaluru" });
    await expectCode(addToCart(ctx, add("D0002")), "DIET_CONFLICT");
  });

  it("rejects closed restaurants and other cities", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    await expectCode(addToCart(ctx, add("D0301")), "RESTAURANT_CLOSED");
    await expectCode(addToCart(ctx, add("D0026")), "CITY_MISMATCH");
  });

  it("sets quantity (idempotent 'make it two') and 0 removes", async () => {
    const { ctx } = await makeUser({ diet: "veg", city: "Bengaluru" });
    await addToCart(ctx, add("D0001"));
    let cart = await addToCart(ctx, add("D0001"));
    expect(cart.items).toEqual([expect.objectContaining({ dish_id: "D0001", quantity: 1 })]);
    cart = await addToCart(ctx, add("D0001", { quantity: 2 }));
    expect(cart.items[0].quantity).toBe(2);
    expect(cart.total).toBe(343 * 2);
    cart = await addToCart(ctx, add("D0001", { quantity: 0 }));
    expect(cart.items).toEqual([]);
    expect(cart.restaurant).toBeNull();
  });

  it("one restaurant per cart unless replace_cart", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    await addToCart(ctx, add("D0001"));
    await expectCode(addToCart(ctx, add("D0151")), "CART_RESTAURANT_CONFLICT"); // R007
    const cart = await addToCart(ctx, add("D0151", { replace_cart: true }));
    expect(cart.items.map((i) => i.dish_id)).toEqual(["D0151"]);
  });
});

describe("preview_order / place_order confirmation flow", () => {
  async function readyUser() {
    const u = await makeUser({ diet: "veg", city: "Bengaluru", budget: 500 });
    await addToCart(u.ctx, add("D0001"));
    return u;
  }

  it("happy path: preview -> place -> PLACED, cart cleared, id single-use", async () => {
    const { ctx } = await readyUser();
    const p = await previewOrder(ctx);
    expect(p.confirmation_id).toMatch(/^cnf_/);
    expect(p.total).toBe(343);
    expect(p.requires_high_value_confirmation).toBe(false);
    const order = await placeOrder(ctx, { confirmation_id: p.confirmation_id });
    expect(order.status).toBe("PLACED");
    expect((await viewCart(ctx)).items).toEqual([]);
    await expectCode(placeOrder(ctx, { confirmation_id: p.confirmation_id }), "CONFIRMATION_USED");
  });

  it("never places without a real confirmation id", async () => {
    const { ctx } = await readyUser();
    await expectCode(placeOrder(ctx, { confirmation_id: "cnf_made_up_by_a_model" }), "CONFIRMATION_INVALID");
    await expectCode(placeOrder(ctx, { confirmation_id: "yes" }), "CONFIRMATION_INVALID");
    const count = await getDb().select().from(orders).where(eq(orders.userId, ctx.userId));
    expect(count).toEqual([]);
  });

  it("rejects an expired id", async () => {
    const { ctx } = await readyUser();
    const p = await previewOrder(ctx);
    await getDb()
      .update(orderPreviews)
      .set({ expiresAt: sql`now() - interval '1 second'` })
      .where(eq(orderPreviews.id, p.confirmation_id));
    await expectCode(placeOrder(ctx, { confirmation_id: p.confirmation_id }), "CONFIRMATION_EXPIRED");
  });

  it("a newer preview retires the older id", async () => {
    const { ctx } = await readyUser();
    const first = await previewOrder(ctx);
    await previewOrder(ctx);
    await expectCode(placeOrder(ctx, { confirmation_id: first.confirmation_id }), "CONFIRMATION_EXPIRED");
  });

  it("rejects if the cart changed after the preview", async () => {
    const { ctx } = await readyUser();
    const p = await previewOrder(ctx);
    await addToCart(ctx, add("D0001", { quantity: 3 }));
    await expectCode(placeOrder(ctx, { confirmation_id: p.confirmation_id }), "CART_CHANGED_SINCE_PREVIEW");
  });

  it("another user's confirmation id is useless", async () => {
    const a = await readyUser();
    const b = await readyUser();
    const p = await previewOrder(a.ctx);
    await expectCode(placeOrder(b.ctx, { confirmation_id: p.confirmation_id }), "CONFIRMATION_INVALID");
  });

  it("above ₹2,000 needs the exact total re-confirmed", async () => {
    const { ctx } = await makeUser({ diet: "veg", city: "Bengaluru", budget: 500 });
    await addToCart(ctx, add("D0001", { quantity: 7 })); // 7 x 343 = 2401
    const p = await previewOrder(ctx);
    expect(p.total).toBe(2401);
    expect(p.requires_high_value_confirmation).toBe(true);
    expect(p.over_budget).toBe(true);
    await expectCode(placeOrder(ctx, { confirmation_id: p.confirmation_id }), "HIGH_VALUE_CONFIRMATION_REQUIRED");
    await expectCode(
      placeOrder(ctx, { confirmation_id: p.confirmation_id, confirm_high_value_total: 2400 }),
      "HIGH_VALUE_CONFIRMATION_REQUIRED",
    );
    const order = await placeOrder(ctx, { confirmation_id: p.confirmation_id, confirm_high_value_total: 2401 });
    expect(order.total).toBe(2401);
  });

  it("empty cart can't be previewed", async () => {
    const { ctx } = await makeUser({ diet: "veg" });
    await expectCode(previewOrder(ctx), "CART_EMPTY");
  });
});

describe("track_order / cancel_order", () => {
  async function placed() {
    const u = await makeUser({ diet: "veg", city: "Bengaluru" });
    await addToCart(u.ctx, add("D0001"));
    const p = await previewOrder(u.ctx);
    const o = await placeOrder(u.ctx, { confirmation_id: p.confirmation_id });
    return { ...u, orderId: o.order_id };
  }

  it("tracks the latest order and its lifecycle", async () => {
    const { ctx, orderId } = await placed();
    const t = await trackOrder(ctx);
    expect(t.order_id).toBe(orderId);
    expect(["PLACED", "ACCEPTED"]).toContain(t.status);
    // move the order 2 hours into the past: it must be delivered
    await getDb().update(orders).set({ placedAt: sql`now() - interval '2 hours'` }).where(eq(orders.id, orderId));
    const later = await trackOrder(ctx, orderId);
    expect(later.status).toBe("DELIVERED");
    expect(later.status_history.map((h) => h.status)).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  });

  it("cancels while PLACED/ACCEPTED, then refuses", async () => {
    const { ctx, orderId } = await placed();
    const c = await cancelOrder(ctx, orderId);
    expect(c.status).toBe("CANCELLED");
    await expectCode(cancelOrder(ctx, orderId), "ORDER_NOT_CANCELLABLE");
  });

  it("refuses to cancel once PREPARING", async () => {
    const { ctx, orderId } = await placed();
    await getDb().update(orders).set({ placedAt: sql`now() - interval '5 minutes'` }).where(eq(orders.id, orderId));
    await expectCode(cancelOrder(ctx, orderId), "ORDER_NOT_CANCELLABLE");
  });

  it("other users can't see or cancel my order", async () => {
    const { orderId } = await placed();
    const { ctx: other } = await makeUser({ diet: "veg" });
    await expectCode(trackOrder(other, orderId), "NOT_FOUND");
    await expectCode(cancelOrder(other, orderId), "NOT_FOUND");
  });
});

describe("search ranking", () => {
  it("'dosa' finds dosa dishes, not desserts from a restaurant named 'Dosa Junction'", async () => {
    const { ctx } = await makeUser({ diet: "veg", city: "Bengaluru" });
    const out = await searchRestaurants(ctx, search({ query: "dosa", limit: 5 }));
    expect(out.results.length).toBeGreaterThan(0);
    expect(out.results[0].matching_dishes[0].name).toMatch(/dosa/i);
  });

  it("a full restaurant name still finds that restaurant", async () => {
    const { ctx } = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    const out = await searchRestaurants(ctx, search({ query: "Dosa Junction 7", limit: 5 }));
    expect(out.results[0].restaurant_id).toBe("R007");
  });
});
