import { describe, expect, it } from "vitest";
import { etaMinutes, haversineKm, orderPrepMinutes, travelMinutes } from "@/domain/eta";
import { canCancel, orderTimeline } from "@/domain/lifecycle";
import {
  cartHash,
  isHighValue,
  newConfirmationId,
  unsafeReasons,
} from "@/domain/guardrails";
import type { DishFacts, RestaurantFacts, UserConstraints } from "@/domain/types";

describe("ETA", () => {
  it("haversine is about right (Bengaluru MG Road -> Whitefield ~ 14 km)", () => {
    const km = haversineKm({ lat: 12.9756, lng: 77.6066 }, { lat: 12.9698, lng: 77.75 });
    expect(km).toBeGreaterThan(13);
    expect(km).toBeLessThan(17);
  });
  it("same point = pickup time only", () => {
    const p = { lat: 13, lng: 77 };
    expect(travelMinutes(p, p)).toBe(5);
    expect(etaMinutes(10, p, p)).toBe(15);
  });
  it("grows with distance", () => {
    const a = { lat: 13, lng: 77 };
    expect(travelMinutes(a, { lat: 13.05, lng: 77 })).toBeLessThan(travelMinutes(a, { lat: 13.1, lng: 77 }));
  });
  it("order prep is the slowest dish", () => {
    expect(orderPrepMinutes([10, 25, 12])).toBe(25);
  });
});

describe("order lifecycle simulator", () => {
  const placedAt = new Date("2026-12-21T12:00:00Z");
  const order = { placedAt, prepMinutes: 15, etaMinutes: 35, cancelledAt: null };
  const at = (min: number) => new Date(placedAt.getTime() + min * 60_000);

  it("walks PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED", () => {
    expect(orderTimeline(order, at(0)).status).toBe("PLACED");
    expect(orderTimeline(order, at(0.6)).status).toBe("ACCEPTED");
    expect(orderTimeline(order, at(5)).status).toBe("PREPARING");
    expect(orderTimeline(order, at(17)).status).toBe("OUT_FOR_DELIVERY");
    const done = orderTimeline(order, at(40));
    expect(done.status).toBe("DELIVERED");
    expect(done.history.map((h) => h.status)).toEqual([
      "PLACED",
      "ACCEPTED",
      "PREPARING",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]);
    expect(done.etaMinutesRemaining).toBe(0);
  });

  it("SIM_SPEED compresses time", () => {
    expect(orderTimeline(order, at(4), 10).status).toBe("DELIVERED");
  });

  it("cancel freezes the timeline", () => {
    const cancelled = { ...order, cancelledAt: at(0.7) };
    const t = orderTimeline(cancelled, at(60));
    expect(t.status).toBe("CANCELLED");
    expect(t.history.map((h) => h.status)).toEqual(["PLACED", "ACCEPTED", "CANCELLED"]);
  });

  it("cancel allowed only before cooking starts", () => {
    expect(canCancel("PLACED")).toBe(true);
    expect(canCancel("ACCEPTED")).toBe(true);
    expect(canCancel("PREPARING")).toBe(false);
    expect(canCancel("DELIVERED")).toBe(false);
    expect(canCancel("CANCELLED")).toBe(false);
  });
});

describe("unsafeReasons (the core guardrail)", () => {
  const restaurant: RestaurantFacts = { id: "R007", city: "Bengaluru", isOpen: true, openHours: "10:00-23:00", lat: 13, lng: 77 };
  const chikki: DishFacts = {
    id: "D0156",
    name: "Peanut Chikki (Regular)",
    vegType: "veg",
    jainFriendly: true,
    allergens: ["peanut"],
    price: 120,
    prepMinutes: 10,
    spiceLevel: 0,
  };
  const user: UserConstraints = { diet: "nonveg", allergens: ["peanut"], city: "Bengaluru" };

  it("blocks a dish with the user's allergen", () => {
    expect(unsafeReasons(chikki, restaurant, user).map((r) => r.code)).toEqual(["ALLERGEN_CONFLICT"]);
  });
  it("session allergens add to the profile", () => {
    const u = { ...user, allergens: [] };
    expect(unsafeReasons(chikki, restaurant, u)).toEqual([]);
    expect(unsafeReasons(chikki, restaurant, u, ["peanut"]).map((r) => r.code)).toEqual(["ALLERGEN_CONFLICT"]);
  });
  it("blocks diet violations, closed restaurants and other cities", () => {
    const chicken = { ...chikki, vegType: "nonveg" as const, allergens: [] };
    const codes = unsafeReasons(chicken, { ...restaurant, isOpen: false, city: "Pune" }, { diet: "veg", allergens: [], city: "Bengaluru" }).map(
      (r) => r.code,
    );
    expect(codes).toEqual(["DIET_CONFLICT", "RESTAURANT_CLOSED", "CITY_MISMATCH"]);
  });
});

describe("checkout helpers", () => {
  it("high value is strictly above 2000", () => {
    expect(isHighValue(2000)).toBe(false);
    expect(isHighValue(2001)).toBe(true);
  });
  it("cart hash ignores line order but not quantity", () => {
    const a = cartHash("R001", [{ dishId: "D0001", quantity: 1 }, { dishId: "D0002", quantity: 2 }]);
    const b = cartHash("R001", [{ dishId: "D0002", quantity: 2 }, { dishId: "D0001", quantity: 1 }]);
    const c = cartHash("R001", [{ dishId: "D0001", quantity: 2 }, { dishId: "D0002", quantity: 2 }]);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });
  it("confirmation ids are unique and unguessable-length", () => {
    const ids = new Set(Array.from({ length: 1000 }, newConfirmationId));
    expect(ids.size).toBe(1000);
    expect([...ids][0]).toMatch(/^cnf_[A-Za-z0-9_-]{22}$/);
  });
});
