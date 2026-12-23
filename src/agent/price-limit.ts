/**
 * The price limit a user states in the chat ("a dessert under 150"), read by code, not by the model.
 * Only the user's own messages count, and only since their last placed order. The latest statement wins:
 * - "under 300", "max ₹300", "300 se kam"    sets the limit
 * - "₹250 is fine", "ok 250"                 raises it, once a limit exists (a bare "yes" does not)
 * - "any price", "forget the budget"         clears it
 * Limits per person or per dish ("under 200 each") are left to the model: they don't cap the order total.
 */
import { latinWords } from "./hindi";
import { textOf, toolData, toolNameOf, type ChatMessage } from "./gates";

// Not a price if a unit follows: "under 30 minutes", "under 500 calories".
const UNIT = String.raw`(?!\s*(?:-\s*)?(?:min|minutes?|mins|hours?|hrs?|km|cal|calories|kcal|stars?|people|persons?|items?|%))`;
const AMOUNT = String.raw`(₹|rs\.?|inr|rupees)?\s*(\d[\d,]*(?:\.\d+)?)(?![\d,.]*\d)\s*(k\b)?${UNIT}`;
const BEFORE = String.raw`(?:under|below|less than|cheaper than|within|up\s?to|at most|not? more than|not (?:above|over)|max(?:imum)?(?: of| is)?|(?:budget|limit)(?: is| of| to|:)?|raise (?:it|the limit|my limit|the budget|my budget) to|<=?)`;
const AFTER = String.raw`\s*(?:rs\.?|rupees|₹|/-)?\s*(?:se kam|ke andar|ke neeche|tak\b|or less|or under|max\b|maximum)`;

const SETS = [new RegExp(String.raw`\b${BEFORE}\s*${AMOUNT}`, "gi"), new RegExp(`${AMOUNT}${AFTER}`, "gi"), new RegExp(String.raw`<=?\s*${AMOUNT}`, "gi")];
const ANY_AMOUNT = new RegExp(AMOUNT, "gi");
const PER_UNIT = /\b(each|per (person|head|plate|dish|item)|apiece)\b/i;
const CLEARS = /\b(any price|no (price )?limit|price (doesn'?t|does not) matter|(forget|ignore|remove) (the |my )?(budget|price|limit)|koi bhi price)\b/i;
const REJECTS = /\b(no|not|too|don'?t|expensive|costly|above|over|instead|cheaper|nahi|nahin|mehnga|zyada)\b/i;

/** Rupee amounts matched by `re`. Bare numbers below 50 are quantities, not prices. */
function amounts(text: string, re: RegExp): { value: number; currency: boolean }[] {
  return [...text.matchAll(re)]
    .map((m) => ({ value: Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1), currency: !!m[1] }))
    .filter((a) => a.currency || a.value >= 50);
}

function nextLimit(limit: number | null, text: string): number | null {
  if (CLEARS.test(text)) return null;
  const stated = SETS.flatMap((re) => amounts(text, re));
  if (stated.length) return PER_UNIT.test(text) ? null : stated[stated.length - 1].value;
  if (limit === null || REJECTS.test(text)) return limit;
  // With a limit in place, naming a higher amount accepts it. In a long message, only with a currency sign.
  const named = amounts(text, ANY_AMOUNT).filter((a) => a.currency || text.length <= 40);
  return Math.max(limit, ...named.map((a) => a.value));
}

export function statedPriceLimit(messages: ChatMessage[]): number | null {
  let limit: number | null = null;
  for (const m of messages) {
    if (m.role === "user") limit = nextLimit(limit, latinWords(textOf(m)));
    else if (m.parts.some((p) => toolNameOf(p) === "place_order" && toolData(p))) limit = null; // next order starts fresh
  }
  return limit;
}

export function overLimitMessage(total: number, limit: number): string {
  return `The total ₹${total} is above the ₹${limit} limit the user set in this chat. Do not order it. Tell the user, and offer something within ₹${limit} or ask what new limit they want, as an amount (e.g. "up to ₹${total}"). Remove dishes that don't fit with add_to_cart quantity 0.`;
}
