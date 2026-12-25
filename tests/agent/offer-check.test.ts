/** The eval's "right pick" check, on offers taken from real runs. */
import { describe, expect, it } from "vitest";
import { cartMatchesFirstOffer, enoughPortions, madeUpOffers } from "../../scripts/offer-check";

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

  it("reads names written with no-break spaces (Run 10, #5)", () => {
    const seen = at("Masala Kitchen 17", "Paneer Butter Masala", "Kadai Paneer (Special)");
    const offer = "such as Paneer\u202fButter\u202fMasala or Kadai\u202fPaneer?";
    expect(cartMatchesFirstOffer(offer, seen, [seen[1]])).toBe(false);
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

describe("madeUpOffers", () => {
  const dish = (restaurant: string, name: string, price: number) => ({ restaurant, dish: name, price });
  const chole = [dish("Masala Kitchen 17", "Chole Bhature (Special)", 286), dish("Masala Kitchen 17", "Chole Bhature (Combo)", 228)];
  const rice = [dish("Dosa Junction 51", "Schezwan Fried Rice", 286), dish("Sweet House 27", "Schezwan Fried Rice (Regular)", 184)];

  it("catches one dish's name with another's price (24 Dec, #35)", () => {
    expect(madeUpOffers("1. **Masala Kitchen 17** - Chole Bhature (Combo) for ₹286 (ETA: 34 mins)", chole)).toHaveLength(1);
    expect(madeUpOffers("1. **Masala Kitchen 17** - Chole Bhature (Special) for ₹286 (ETA: 34 mins)", chole)).toEqual([]);
  });

  it("catches a dish the restaurant does not have (24 Dec, #33)", () => {
    const offer = "1. **Schezwan Fried Rice (Regular)** from **Dosa Junction 51** - ₹184\n2. **Schezwan Fried Rice (Regular)** from **Sweet House 27** - ₹184";
    expect(madeUpOffers(offer, rice)).toEqual(["1. Schezwan Fried Rice (Regular) from Dosa Junction 51 - ₹184"]);
  });

  it("catches a dish no tool returned", () => {
    expect(madeUpOffers("1. Truffle Pizza from Dosa Junction 51, ₹184", rice)).toHaveLength(1);
  });

  it("accepts a total next to the price, and skips lines that are not dishes", () => {
    expect(madeUpOffers("1. Chole Bhature (Combo) from Masala Kitchen 17, ₹228 each (total ₹456)", chole)).toEqual([]);
    expect(madeUpOffers("1. Raise your limit to ₹300\n2. Try another dish", chole)).toEqual([]);
  });
});

describe("enoughPortions", () => {
  const order = (...quantities: number[]) => [{ items: quantities.map((quantity) => ({ quantity })) }];

  it("fails one portion for two people (24 Dec, #36)", () => {
    expect(enoughPortions("chicken biryani for two", order(1))).toBe(false);
    expect(enoughPortions("chicken biryani for two", order(2))).toBe(true);
    expect(enoughPortions("chicken biryani for two", order(1, 1))).toBe(true);
  });

  it("has no opinion without that wording or without an order", () => {
    expect(enoughPortions("make it two", order(1))).toBeNull();
    expect(enoughPortions("chicken biryani for two", [])).toBeNull();
  });
});
