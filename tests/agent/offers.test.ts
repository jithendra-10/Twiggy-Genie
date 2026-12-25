/** Offers corrected in code. The wrong lines are Genie's own, from Run 10 against the live site. */
import { describe, expect, it } from "vitest";
import type { TextStreamPart, ToolSet } from "ai";
import { correctOffer, OfferFixer, offersIn, offersInHistory, offerTransform, type Offer } from "@/agent/offers";

const offer = (dish: string, restaurant: string, price: number, eta: number): Offer => ({ dish, restaurant, price, eta });
const darbar = "Urban Darbar 110";
const express = "Masala Express 107";
const seen = [
  offer("Millet Khichdi", darbar, 338, 44),
  offer("Quinoa Salad (Combo)", darbar, 270, 29),
  offer("Schezwan Fried Rice (Large)", express, 228, 49),
  offer("Schezwan Fried Rice (Regular)", express, 228, 29),
  offer("Veg Dum Biryani (Large)", "Green House 20", 272, 48),
  offer("Veg Dum Biryani (Regular)", "Green House 20", 272, 35),
  offer("Chole Bhature (Special)", "Masala Kitchen 17", 286, 34),
  offer("Chole Bhature (Combo)", "Masala Kitchen 17", 228, 34),
  offer("Hyderabadi Chicken Biryani", "Masala Cafe 68", 231, 43),
];

describe("correctOffer", () => {
  it("leaves a right line exactly as written, with bold or a total for two", () => {
    for (const line of ["1. Millet Khichdi from Urban Darbar 110, ₹338, 44 min", "2. **Millet Khichdi** from Urban Darbar 110, ₹338, 44 min (for two: ₹676)", "1. Millet Khichdi from Urban Darbar 110, ₹338"]) {
      expect(correctOffer(line, seen)).toBe(line);
    }
  });

  it("replaces a size and price that dish does not have (#2)", () => {
    expect(correctOffer("2. Millet Khichdi (Combo) from Urban Darbar 110, ₹270, 29 min", seen)).toBe("2. Millet Khichdi from Urban Darbar 110, ₹338, 44 min");
  });

  it("corrects an invented size (#11) and a name with another size's price (#35)", () => {
    expect(correctOffer("3. Schezwan Fried Rice (Combo) from Masala Express 107, ₹228, 29 min", seen)).toBe("3. Schezwan Fried Rice (Regular) from Masala Express 107, ₹228, 29 min");
    expect(correctOffer("1. Chole Bhature (Combo) from Masala Kitchen 17, ₹286, 34 min", seen)).toBe("1. Chole Bhature (Special) from Masala Kitchen 17, ₹286, 34 min");
  });

  it("corrects an ETA that belongs to another size (#14)", () => {
    expect(correctOffer("2. Veg Dum Biryani (Large) from Green House 20, ₹272, 35 min", seen)).toBe("2. Veg Dum Biryani (Large) from Green House 20, ₹272, 48 min");
  });

  it("corrects a misspelled name (#8) and keeps the total", () => {
    expect(correctOffer("1. Hyderabadi Chicken Biryanis from Masala Cafe 68, ₹231, 43 min (for two: ₹462)", seen)).toBe("1. Hyderabadi Chicken Biryani from Masala Cafe 68, ₹231, 43 min (for two: ₹462)");
  });

  it("moves the total with a corrected price", () => {
    expect(correctOffer("1. Millet Khichdi (Combo) from Urban Darbar 110, ₹270, 29 min (₹540 for two)", seen)).toContain("₹338, 44 min (₹676 for two)");
  });

  it("does not guess when nothing real is close, and ignores other lines", () => {
    for (const line of ["1. Pizza from Urban Darbar 110, ₹99, 10 min", "1. Jeera Rice from Nowhere 9, ₹99, 10 min", "1 x Millet Khichdi (₹270)", "Total ₹270", ""]) {
      expect(correctOffer(line, seen)).toBe(line);
    }
  });
});

describe("OfferFixer", () => {
  const wrong = "Two options:\n\n1. Schezwan Fried Rice (Combo) from Masala Express 107, ₹228, 29 min\n2. Millet Khichdi from Urban Darbar 110, ₹338, 44 min\n\nWhich one?";

  it("gives the same text however the stream is cut", () => {
    for (const size of [1, 3, 7, 40, 500]) {
      const f = new OfferFixer((l) => correctOffer(l, seen));
      let out = "";
      for (let i = 0; i < wrong.length; i += size) out += f.push(wrong.slice(i, i + size));
      expect(out + f.end()).toBe(wrong.replace("(Combo)", "(Regular)"));
    }
  });

  it("passes ordinary text at once and holds only a numbered line", () => {
    const f = new OfferFixer((l) => l);
    expect(f.push("Here are")).toBe("Here are");
    expect(f.push(" 2 options\n1. Mil")).toBe(" 2 options\n");
    expect(f.end()).toBe("1. Mil");
  });
});

const result = { structuredContent: { results: [{ name: express, matching_dishes: [{ name: "Schezwan Fried Rice (Regular)", price: 228, eta_minutes: 29 }] }] } };

describe("where real offers come from", () => {
  it("reads search and menu results, without unsafe dishes, and ignores errors", () => {
    expect(offersIn("search_restaurants", result)).toEqual([offer("Schezwan Fried Rice (Regular)", express, 228, 29)]);
    const menu = { structuredContent: { restaurant: { name: "X 1" }, dishes: [{ name: "A", price: 1, eta_minutes: 2 }, { name: "B", price: 1, safe_for_user: false }] } };
    expect(offersIn("get_menu", menu)).toEqual([offer("A", "X 1", 1, 2)]);
    expect(offersIn("search_restaurants", { isError: true })).toEqual([]);
    expect(offersInHistory([{ role: "assistant", parts: [{ type: "tool-search_restaurants", output: result }, { type: "text", text: "hi" }] }])).toHaveLength(1);
  });

  it("corrects a reply using results from the same stream, and reports it", async () => {
    const chunks = [
      { type: "tool-result", toolName: "search_restaurants", output: result },
      { type: "text-start", id: "t" },
      { type: "text-delta", id: "t", text: "1. Schezwan Fried Rice (Combo) from Masala" },
      { type: "text-delta", id: "t", text: " Express 107, ₹228, 29 min" },
      { type: "text-end", id: "t" },
    ] as unknown as TextStreamPart<ToolSet>[];
    const fixes: string[] = [];
    const out: TextStreamPart<ToolSet>[] = [];
    const stream = new ReadableStream<TextStreamPart<ToolSet>>({ start: (c) => (chunks.forEach((x) => c.enqueue(x)), c.close()) });
    const reader = stream.pipeThrough(offerTransform([], (w) => fixes.push(w))()).getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) out.push(r.value);
    expect(out.map((c) => c.type)).toEqual(["tool-result", "text-start", "text-delta", "text-end"]);
    expect(out[2]).toMatchObject({ text: "1. Schezwan Fried Rice (Regular) from Masala Express 107, ₹228, 29 min" });
    expect(fixes).toHaveLength(1);
  });
});
