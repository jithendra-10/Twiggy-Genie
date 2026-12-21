import { describe, expect, it } from "vitest";
import { MAX_SEARCHES, MAX_STEPS, stepPolicy } from "@/agent/policy";

const ALL = ["search_restaurants", "get_menu", "add_to_cart"];

describe("stepPolicy", () => {
  it("leaves early steps alone", () => expect(stepPolicy(0, [], ALL)).toBeUndefined());
  it("turns search off after the search budget is spent", () => {
    const calls = Array(MAX_SEARCHES).fill("search_restaurants");
    expect(stepPolicy(MAX_SEARCHES, calls, ALL)).toEqual({ activeTools: ["get_menu", "add_to_cart"] });
  });
  it("forces a text reply on the last step", () => expect(stepPolicy(MAX_STEPS - 1, [], ALL)).toEqual({ toolChoice: "none" }));
});
