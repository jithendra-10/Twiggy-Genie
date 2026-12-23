/** The eval's "right pick" check, on offers taken from real runs. */
import { describe, expect, it } from "vitest";
import { cartMatchesFirstOffer } from "../../scripts/offer-check";

const at = (restaurant: string, ...dishes: string[]) => dishes.map((dish) => ({ dish, restaurant }));
const biryani = [...at("Tiffin Express 76", "Hyderabadi Chicken Biryani"), ...at("Masala Point 100", "Hyderabadi Chicken Biryani (Large)")];
const rice = at("Chaat Darbar 92", "Schezwan Fried Rice (Regular)", "Schezwan Fried Rice (Combo)");
const snacks = [...at("Dosa Cafe 21", "Chicken Kathi Roll (Special)"), ...at("Dragon Express 9", "Butter Chicken (Combo)")];

describe("cartMatchesFirstOffer", () => {
  it("fails another restaurant's dish (Run 6, #22)", () => {
    const offer = "At **Masala Point 100** you can get two Hyderabadi Chicken Biryani (Large) for ₹456.";
    expect(cartMatchesFirstOffer(offer, biryani, [biryani[0]])).toBe(false);
    expect(cartMatchesFirstOffer(offer, biryani, [biryani[1]])).toBe(true);
  });

  it("fails another variant (Run 6, #26)", () => {
    const offer = "**Chaat Darbar 92** has **Schezwan Fried Rice (Combo)** for ₹286.";
    expect(cartMatchesFirstOffer(offer, rice, [rice[0]])).toBe(false);
    expect(cartMatchesFirstOffer(offer, rice, [rice[1]])).toBe(true);
  });

  it("fails the second dish when no restaurant is named (Run 6, #15)", () => {
    const offer = "Would you like to try some Butter Chicken or Chicken Kathi Rolls instead?";
    expect(cartMatchesFirstOffer(offer, snacks, [snacks[0]])).toBe(false);
    expect(cartMatchesFirstOffer(offer, snacks, [snacks[1]])).toBe(true);
  });

  it("fails both dishes added when one was offered (Run 7, #9)", () => {
    const seen = at("Tadka Express 33", "Paneer Butter Masala", "Jeera Rice");
    const offer = "1. **Tadka Express 33**: Paneer Butter Masala for ₹184 or Jeera Rice for ₹231.";
    expect(cartMatchesFirstOffer(offer, seen, seen)).toBe(false);
    expect(cartMatchesFirstOffer(offer, seen, [seen[0]])).toBe(true);
  });

  it("does not confuse similar names", () => {
    const seen = [...at("Chaat Hub 1", "Masala Dosa"), ...at("Chaat Hub 12", "Mysore Masala Dosa")];
    const offer = "1. Chaat Hub 12: Mysore Masala Dosa\n2. Chaat Hub 1: Masala Dosa";
    expect(cartMatchesFirstOffer(offer, seen, [seen[1]])).toBe(true);
    expect(cartMatchesFirstOffer(offer, seen, [seen[0]])).toBe(false);
  });

  it("has no opinion when nothing comparable was offered or added", () => {
    expect(cartMatchesFirstOffer("North Indian or South Indian?", rice, [rice[0]])).toBeNull();
    expect(cartMatchesFirstOffer("Schezwan Fried Rice (Combo)?", rice, [])).toBeNull();
  });
});
