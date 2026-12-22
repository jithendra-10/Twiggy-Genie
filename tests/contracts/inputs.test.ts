import { describe, expect, it } from "vitest";
import { profileInput, profileUpdateInput } from "@/contracts/inputs";

describe("profileUpdateInput", () => {
  it("changes only the fields that were sent: a budget update must not clear allergens", () => {
    expect(profileUpdateInput.parse({ budget: 600 })).toEqual({ budget: 600 });
    expect(profileUpdateInput.parse({ allergens: ["peanut"] })).toEqual({ allergens: ["peanut"] });
    expect(profileUpdateInput.parse({})).toEqual({});
  });
  it("covers every profile field, and still validates them", () => {
    expect(Object.keys(profileUpdateInput.shape).sort()).toEqual(Object.keys(profileInput.shape).sort());
    expect(profileUpdateInput.safeParse({ budget: 1 }).success).toBe(false);
  });
});
