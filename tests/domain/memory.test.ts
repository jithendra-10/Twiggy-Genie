import { describe, expect, it } from "vitest";
import { deriveUsuals, type PastOrder } from "@/domain/memory";

/** order("R1", "A", ["B", 2]) = one A and two B from R1. */
const order = (restaurantId: string, ...items: (string | [string, number])[]): PastOrder => ({
  restaurantId,
  items: items.map((i) => (typeof i === "string" ? { dishId: i, quantity: 1 } : { dishId: i[0], quantity: i[1] })),
});

describe("deriveUsuals (orders are newest first)", () => {
  it("needs two orders from a place before calling it a habit", () => {
    expect(deriveUsuals([])).toEqual([]);
    expect(deriveUsuals([order("R1", "A"), order("R2", "B")])).toEqual([]);
  });

  it("keeps the regular dish and drops the one-off", () => {
    expect(deriveUsuals([order("R1", "A", "B"), order("R1", "A"), order("R1", "A", "C")])).toEqual([
      { restaurantId: "R1", timesOrdered: 3, items: [{ dishId: "A", quantity: 1 }] },
    ]);
  });

  it("uses the most common quantity, and the newest on a tie", () => {
    expect(deriveUsuals([order("R1", ["A", 5]), order("R1", ["A", 2]), order("R1", ["A", 2])])[0].items).toEqual([{ dishId: "A", quantity: 2 }]);
    expect(deriveUsuals([order("R1", ["A", 3]), order("R1", ["A", 1])])[0].items).toEqual([{ dishId: "A", quantity: 3 }]);
  });

  it("falls back to the latest order there when every order was different", () => {
    expect(deriveUsuals([order("R1", "C"), order("R1", "B"), order("R1", "A")])[0].items).toEqual([{ dishId: "C", quantity: 1 }]);
  });

  it("ranks by number of orders, then by most recent, and caps the list", () => {
    const orders = ["R4", "R3", "R1", "R2", "R4", "R3", "R1", "R2", "R2"].map((r) => order(r, "X"));
    expect(deriveUsuals(orders).map((u) => u.restaurantId)).toEqual(["R2", "R4", "R3"]);
  });
});
