import { describe, expect, it } from "vitest";
import { dietAllows, parseDiet, stricterDiet } from "@/domain/diet";
import { allergenConflicts, normalizeAllergens } from "@/domain/allergens";
import { loadDishes } from "../helpers/dataset";

const veg = { vegType: "veg" as const, jainFriendly: false };
const vegJain = { vegType: "veg" as const, jainFriendly: true };
const egg = { vegType: "egg" as const, jainFriendly: false };
const meat = { vegType: "nonveg" as const, jainFriendly: false };

describe("dietAllows", () => {
  it("veg allows only veg", () => {
    expect([veg, vegJain, egg, meat].map((d) => dietAllows("veg", d))).toEqual([true, true, false, false]);
  });
  it("jain allows only jain-friendly veg", () => {
    expect([veg, vegJain, egg, meat].map((d) => dietAllows("jain", d))).toEqual([false, true, false, false]);
  });
  it("eggetarian allows veg and egg", () => {
    expect([veg, vegJain, egg, meat].map((d) => dietAllows("eggetarian", d))).toEqual([true, true, true, false]);
  });
  it("nonveg allows everything", () => {
    expect([veg, vegJain, egg, meat].every((d) => dietAllows("nonveg", d))).toBe(true);
  });
  it("no dataset dish breaks the jain rule (jain-friendly dishes are all veg)", () => {
    const bad = loadDishes().filter((d) => d.jainFriendly && d.vegType !== "veg");
    expect(bad).toEqual([]);
  });
});

describe("parseDiet / stricterDiet", () => {
  it("parses common spellings", () => {
    expect(parseDiet("Vegetarian")).toBe("veg");
    expect(parseDiet("non-veg")).toBe("nonveg");
    expect(parseDiet("JAIN")).toBe("jain");
    expect(parseDiet("eggetarian")).toBe("eggetarian");
    expect(parseDiet("carnivore")).toBeUndefined();
  });
  it("a request can only tighten the profile diet", () => {
    expect(stricterDiet("veg", "nonveg")).toBe("veg");
    expect(stricterDiet("nonveg", "jain")).toBe("jain");
    expect(stricterDiet("eggetarian", "veg")).toBe("veg");
  });
});

describe("normalizeAllergens", () => {
  it("maps plurals and aliases to canonical tokens", () => {
    expect(normalizeAllergens(["peanuts", "Milk", "prawns", "soya", "eggs", "tree nuts", "wheat"]).known.sort()).toEqual(
      ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"],
    );
  });
  it("'nuts' means both nut allergens (over-avoid is safe)", () => {
    expect(normalizeAllergens(["nuts"]).known.sort()).toEqual(["peanut", "tree_nut"]);
  });
  it("accepts canonical tokens unchanged", () => {
    expect(normalizeAllergens(["tree_nut", "shellfish"]).known.sort()).toEqual(["shellfish", "tree_nut"]);
  });
  it("reports unknown words instead of dropping them", () => {
    expect(normalizeAllergens(["sesame"]).unknown).toEqual(["sesame"]);
  });
});

describe("allergenConflicts", () => {
  it("returns the overlapping allergens", () => {
    expect(allergenConflicts(["gluten", "tree_nut"], ["tree_nut", "peanut"])).toEqual(["tree_nut"]);
    expect(allergenConflicts([], ["peanut"])).toEqual([]);
  });
});
