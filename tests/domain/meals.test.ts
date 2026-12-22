import { describe, expect, it } from "vitest";
import dishes from "../../data/dishes.json";
import restaurants from "../../data/restaurants.json";
import { genieInstructions } from "@/agent/prompt";
import { mealAt, MEALS, opensLate } from "@/domain/meals";
import type { UserCtx } from "@/services/context";

const ist = (time: string) => new Date(`2026-12-22T${time}:00+05:30`);

describe("mealAt (IST, whatever the server's time zone)", () => {
  it.each([
    ["04:59", "late night"],
    ["05:00", "breakfast"],
    ["10:59", "breakfast"],
    ["11:00", "lunch"],
    ["16:00", "evening snack"],
    ["19:00", "dinner"],
    ["22:59", "dinner"],
    ["23:00", "late night"],
    ["00:30", "late night"],
  ])("%s -> %s", (time, meal) => expect(mealAt(ist(time)).name).toBe(meal));
});

it("every suggested word is a real dish, and every meal has veg and Jain choices", () => {
  for (const meal of MEALS) {
    const found = meal.dishes.split(" ").map((w) => dishes.filter((d) => d.name.toLowerCase().includes(w)));
    for (const f of found) expect(f.length).toBeGreaterThan(0);
    expect(found.flat().some((d) => d.veg_type === "veg" && d.jain_friendly)).toBe(true);
  }
});

it("knows which kitchens close after midnight", () => {
  expect(opensLate("18:00-02:00")).toBe(true);
  expect(opensLate("10:00-23:00")).toBe(false);
  expect(opensLate("")).toBe(false);
  expect(restaurants.filter((r) => opensLate(r.open_hours))).toHaveLength(12);
});

describe("Genie's instructions", () => {
  const user = { userId: "u", diet: "veg", allergens: [], city: "Mumbai", budget: 400 } as unknown as UserCtx;
  it("names the current meal", () => expect(genieInstructions(user, ist("08:00"))).toContain("(breakfast time)"));
  it("mentions late kitchens only at night", () => {
    expect(genieInstructions(user, ist("23:30"))).toContain("open_late");
    expect(genieInstructions(user, ist("13:00"))).not.toContain("open_late");
  });
});
