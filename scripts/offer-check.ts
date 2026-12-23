/**
 * Eval check: after "the first option please", is the cart what Genie offered first?
 * Compares Genie's previous message with the cart, using only restaurants and dishes the tools had returned.
 * Without it, "Masala Point 100, ₹456" offered and another restaurant's ₹572 biryani ordered counted as a pass.
 */
export type SeenDish = { dish: string; restaurant: string };

const VARIANT = /\s*\(([^()]*)\)$/;
const baseName = (dish: string) => (/\((Regular|Large|Combo|Special)\)$/i.test(dish) ? dish.replace(VARIANT, "") : dish);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Where `name` first appears, or -1. "Chaat Hub 1" is not found in "Chaat Hub 12". */
const position = (text: string, name: string) => text.search(new RegExp(`${escape(name)}(?!\\d)`, "i"));

/** The name that appears first in the text; if two start at the same place, the longer one. */
function firstNamed(text: string, names: string[]): string | undefined {
  return [...new Set(names)]
    .map((name) => ({ name, at: position(text, name) }))
    .filter((n) => n.at >= 0)
    .sort((a, b) => a.at - b.at || b.name.length - a.name.length)[0]?.name;
}

/** True, false, or null when the offer names nothing we can compare (e.g. "North Indian or South Indian?"). */
export function cartMatchesFirstOffer(offer: string, seen: SeenDish[], cart: SeenDish[]): boolean | null {
  if (!cart.length) return null;
  const text = offer.replace(/[*_`]/g, "");
  const restaurant = firstNamed(text, seen.map((s) => s.restaurant));
  if (restaurant && cart.some((c) => c.restaurant !== restaurant)) return false;
  const base = firstNamed(text, seen.map((s) => baseName(s.dish)));
  if (!base) return restaurant ? true : null;
  const variant = text.slice(position(text, base) + base.length).match(/^\s*\((Regular|Large|Combo|Special)\)/i)?.[1];
  const offered = (variant ? `${base} (${variant})` : base).toLowerCase();
  // Every dish must match: "A or B" offered and both added is a wrong pick too.
  return cart.every((c) => (variant ? c.dish : baseName(c.dish)).toLowerCase() === offered);
}
