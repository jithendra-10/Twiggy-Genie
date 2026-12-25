/**
 * Checks Genie's numbered offers against what the tools returned, before the user sees them.
 * The model sometimes mixes two near-identical dishes: "Millet Khichdi (Combo), ₹270" when the ₹270 Combo
 * is a Quinoa Salad. The prompt asks it to copy lines unchanged, which made this rare but did not end it.
 * Here a line that matches no real offer is replaced by the closest real one from the same restaurant.
 */
import type { TextStreamPart, ToolSet } from "ai";
import type { ChatMessage } from "./gates";

export type Offer = { dish: string; restaurant: string; price: number; eta?: number };

type Dish = { name: string; price: number; eta_minutes?: number; safe_for_user?: boolean };

/** The dishes the model saw in one search_restaurants or get_menu result. */
export function offersIn(toolName: string, output: unknown): Offer[] {
  const data = (output as { structuredContent?: Record<string, unknown> } | undefined)?.structuredContent;
  if (!data) return [];
  const offers = (dishes: Dish[], restaurant: string) =>
    dishes.filter((d) => d.safe_for_user !== false).map((d) => ({ dish: d.name, restaurant, price: d.price, eta: d.eta_minutes }));
  if (toolName === "search_restaurants") {
    return (data.results as { name: string; matching_dishes: Dish[] }[]).flatMap((r) => offers(r.matching_dishes, r.name));
  }
  if (toolName === "get_menu") return offers(data.dishes as Dish[], (data.restaurant as { name: string }).name);
  return [];
}

/** Offers from earlier turns: Genie may list them again. */
export function offersInHistory(messages: ChatMessage[]): Offer[] {
  return messages.flatMap((m) => m.parts).flatMap((p) => offersIn(p.type === "dynamic-tool" ? (p.toolName ?? "") : p.type.replace(/^tool-/, ""), p.output));
}

// "1. Jeera Rice from Dosa Co 25, ₹272, 30 min (for two: ₹544)": number, dish, restaurant, price, ETA, rest.
const OFFER_LINE = /^(\s*\d{1,2}[.)]\s+)(.+?) from (.+?), ₹\s?(\d+(?:,\d+)*)(?:, (\d+) min)?(.*)$/;

/** Some models write names with bold marks, no-break spaces or special hyphens. */
const plain = (s: string) => s.replace(/[*_`]/g, "").replace(/[\u00a0\u202f]/g, " ").replace(/\u2011/g, "-").trim();
const withoutSize = (dish: string) => dish.replace(/\s*\((Regular|Large|Combo|Special)\)$/i, "").toLowerCase();

/** The line as it should be, or unchanged if it is right, is not an offer, or has no real counterpart. */
export function correctOffer(line: string, seen: Offer[]): string {
  const m = plain(line) && line.replace(/[\u00a0\u202f]/g, " ").match(OFFER_LINE);
  if (!m) return line;
  const [, number, rawDish, rawRestaurant, rawPrice, rawEta, rest] = m;
  const dish = plain(rawDish).toLowerCase();
  const restaurant = plain(rawRestaurant).toLowerCase();
  const price = Number(rawPrice.replace(/,/g, ""));
  const eta = rawEta === undefined ? undefined : Number(rawEta);

  const here = seen.filter((o) => o.restaurant.toLowerCase() === restaurant);
  if (here.some((o) => o.dish.toLowerCase() === dish && o.price === price && (eta === undefined || o.eta === eta))) return line;

  // Prefer the same dish in another size. Otherwise (a misspelled name) price and ETA must both match.
  const sameDish = here.filter((o) => withoutSize(o.dish) === withoutSize(dish));
  const options = sameDish.length ? sameDish : here.filter((o) => o.price === price && o.eta === eta);
  // Price says most about which dish was meant, then the exact name, then the ETA (often shared by several dishes).
  const score = (o: Offer) => (o.price === price ? 2 : 0) + (o.dish.toLowerCase() === dish ? 1.5 : 0) + (o.eta === eta ? 0.75 : 0);
  const best = [...options].sort((a, b) => score(b) - score(a))[0];
  if (!best) return line;

  // Totals after the line ("for two: ₹456") follow the price.
  const totals = rest.replace(/₹\s?(\d+(?:,\d+)*)/g, (text, n: string) => {
    const portions = Number(n.replace(/,/g, "")) / price;
    return Number.isInteger(portions) ? `₹${portions * best.price}` : text;
  });
  return `${number}${best.dish} from ${best.restaurant}, ₹${best.price}${best.eta === undefined ? "" : `, ${best.eta} min`}${totals}`;
}

/** Corrects offers in streamed text. Lines that may be a numbered offer are held until complete; other text passes at once. */
export class OfferFixer {
  private held = "";
  private midLine = false; // the start of this line was already sent, so it is not an offer

  constructor(private fix: (line: string) => string) {}

  push(text: string): string {
    let out = "";
    for (const piece of text.split(/(?<=\n)/)) {
      const ends = piece.endsWith("\n");
      if (this.midLine) {
        out += piece;
        this.midLine = !ends;
        continue;
      }
      this.held += piece;
      if (ends) out += this.fix(this.held.slice(0, -1)) + "\n";
      else if (/^\s*(\d.*)?$/.test(this.held)) continue;
      else {
        out += this.held;
        this.midLine = true;
      }
      this.held = "";
    }
    return out;
  }

  end(): string {
    const out = this.held && this.fix(this.held);
    this.held = "";
    this.midLine = false;
    return out;
  }
}

/** For streamText: learns offers from tool results as they pass, and corrects the text after them. */
export function offerTransform(history: ChatMessage[], onFix: (wrong: string) => void) {
  return () => {
    const seen = offersInHistory(history);
    const fixer = new OfferFixer((line) => {
      const fixed = correctOffer(line, seen);
      if (fixed !== line) onFix(line.trim());
      return fixed;
    });
    return new TransformStream<TextStreamPart<ToolSet>, TextStreamPart<ToolSet>>({
      transform(chunk, controller) {
        if (chunk.type === "tool-result") seen.push(...offersIn(chunk.toolName, chunk.output));
        if (chunk.type === "text-delta") {
          const text = fixer.push(chunk.text);
          if (text || chunk.providerMetadata) controller.enqueue({ ...chunk, text });
          return;
        }
        if (chunk.type === "text-end") {
          const text = fixer.end();
          if (text) controller.enqueue({ type: "text-delta", id: chunk.id, text });
        }
        controller.enqueue(chunk);
      },
    });
  };
}
