/**
 * Eval checks on Genie's offers and what it ordered.
 * cartMatchesFirstOffer: after "the first option please", is the cart what Genie offered first? Compares Genie's previous message with the cart, using only restaurants and dishes the tools had returned.
 * Without it, "Masala Point 100, ₹456" offered and another restaurant's ₹572 biryani ordered counted as a pass.
 */
export type SeenDish = { dish: string; restaurant: string; price?: number };

const VARIANT = /\s*\(([^()]*)\)$/;
const baseName = (dish: string) => (/\((Regular|Large|Combo|Special)\)$/i.test(dish) ? dish.replace(VARIANT, "") : dish);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Text as we compare it: no bold marks, and plain spaces and hyphens (Groq writes no-break ones inside dish names). */
const plain = (s: string) => s.replace(/[*_`]/g, "").replace(/[\u00a0\u202f]/g, " ").replace(/\u2011/g, "-");

/** Where `name` first appears, or -1. "Chaat Hub 1" is not found in "Chaat Hub 12". */
const position = (text: string, name: string) => text.search(new RegExp(`${escape(name)}(?!\\d)`, "i"));

/** The name that appears first in the text; if two start at the same place, the longer one. */
function firstNamed(text: string, names: string[]): string | undefined {
  return [...new Set(names)]
    .map((name) => ({ name, at: position(text, name) }))
    .filter((n) => n.at >= 0)
    .sort((a, b) => a.at - b.at || b.name.length - a.name.length)[0]?.name;
}

/** The dish named first in the text: its name without the size, and the size if the text gives one. */
function namedDish(text: string, seen: SeenDish[]): { base: string; variant?: string } | null {
  const base = firstNamed(text, seen.map((s) => baseName(s.dish)));
  if (!base) return null;
  return { base, variant: text.slice(position(text, base) + base.length).match(/^\s*\((Regular|Large|Combo|Special)\)/i)?.[1] };
}

/** With a size, the full name must match. Without one, any size of that dish does. */
const isNamed = (dish: string, { base, variant }: { base: string; variant?: string }) =>
  variant ? dish.toLowerCase() === `${base} (${variant})`.toLowerCase() : baseName(dish).toLowerCase() === base.toLowerCase();

/** True, false, or null when the offer names nothing we can compare (e.g. "North Indian or South Indian?"). */
export function cartMatchesFirstOffer(offer: string, seen: SeenDish[], cart: SeenDish[]): boolean | null {
  if (!cart.length) return null;
  const text = plain(offer);
  const restaurant = firstNamed(text, seen.map((s) => s.restaurant));
  if (restaurant && cart.some((c) => c.restaurant !== restaurant)) return false;
  const named = namedDish(text, seen);
  if (!named) return restaurant ? true : null;
  // Every dish must match: "A or B" offered and both added is a wrong pick too.
  return cart.every((c) => isNamed(c.dish, named));
}

/**
 * Numbered offers with a price that no tool result backs up: wrong dish, wrong restaurant or wrong price.
 * E.g. "Chole Bhature (Combo) ₹286" when ₹286 is the (Special). Lines that name no known dish or restaurant are skipped.
 */
export function madeUpOffers(message: string, seen: SeenDish[]): string[] {
  const lines = plain(message).split("\n").filter((l) => /^\s*\d+[.)]\s/.test(l) && l.includes("₹"));
  return lines.filter((line) => {
    const restaurant = firstNamed(line, seen.map((s) => s.restaurant));
    const named = namedDish(line, seen);
    if (!restaurant && !named) return false;
    const prices = [...line.matchAll(/₹\s?([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")));
    return !seen.some((s) => named && isNamed(s.dish, named) && (!restaurant || s.restaurant === restaurant) && prices.includes(s.price ?? -1));
  });
}

/** "for two" must end in at least two portions per order. null = the intent names no such quantity, or nothing was ordered. */
export function enoughPortions(intent: string, orders: { items: { quantity: number }[] }[]): boolean | null {
  if (!/\bfor two\b/i.test(intent) || !orders.length) return null;
  return orders.every((o) => o.items.reduce((sum, i) => sum + i.quantity, 0) >= 2);
}
