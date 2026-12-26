import { and, eq, gte, lte, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { dishes, restaurants } from "@/db/schema";
import { allergenConflicts, normalizeAllergens, uncheckedAllergensNote } from "@/domain/allergens";
import { dietAllows, stricterDiet } from "@/domain/diet";
import { DomainError } from "@/domain/errors";
import { describeReason, unsafeReasons } from "@/domain/guardrails";
import type { MenuInput, SearchInput } from "@/contracts/inputs";
import type { UserCtx } from "./context";
import { dishDto, dishEta, dishFacts, restaurantDto, restaurantFacts, type DishDto } from "./dto";

// Words that carry no food meaning in a query ("order some spicy food please").
const STOPWORDS = new Set(
  "a an the some any me my i want order get please food dish dishes something for to of and or with from in at near nice good".split(" "),
);

function queryTokens(q: string | undefined): string[] {
  if (!q) return [];
  return q
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w))
    .filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !STOPWORDS.has(w)); // keep numbers: "Spice House 7"
}

const hits = (tokens: string[], text: string) => tokens.filter((t) => text.includes(t)).length;

/**
 * How well a dish matches the query. Dish names count most, then cuisine.
 * Restaurant names only count when they contain every query word ("spice house"),
 * because in this dataset names don't describe the food ("Dosa Junction 7" sells desserts).
 */
function queryScore(tokens: string[], dishName: string, cuisine: string, restaurantName: string): number {
  const words = tokens.filter((t) => !/^\d+$/.test(t));
  const dishScore = 2 * hits(words, dishName.toLowerCase()) + hits(words, cuisine.toLowerCase());
  // whole words, so "7" doesn't match "97"
  const nameWords = new Set(restaurantName.toLowerCase().split(/[^a-z0-9]+/));
  const fullNameMatch = tokens.every((t) => nameWords.has(t));
  const nameScore = fullNameMatch ? (tokens.length >= 2 ? 2 * tokens.length + 1 : 1) : 0;
  return dishScore + nameScore;
}

/** Profile allergens + any extra ones for this request (can only add, never remove). */
export function effectiveAvoid(user: UserCtx, extra: readonly string[] = []): string[] {
  return [...new Set([...user.allergens, ...normalizeAllergens(extra).known])];
}

export async function searchRestaurants(user: UserCtx, input: SearchInput) {
  const city = input.city ?? user.city;
  const diet = stricterDiet(user.diet, input.diet ?? user.diet);
  const avoid = effectiveAvoid(user, input.avoid_allergens);

  const where: SQL[] = [eq(restaurants.city, city)];
  if (input.open_only !== false) where.push(eq(restaurants.isOpen, true));
  if (input.cuisine) where.push(eq(restaurants.cuisine, input.cuisine));
  if (input.min_rating !== undefined) where.push(gte(restaurants.rating, input.min_rating));
  if (input.max_price !== undefined) where.push(lte(dishes.price, input.max_price));
  if (input.min_spice !== undefined) where.push(gte(dishes.spiceLevel, input.min_spice));
  if (input.max_spice !== undefined) where.push(lte(dishes.spiceLevel, input.max_spice));

  const rows = await getDb()
    .select({ d: dishes, r: restaurants })
    .from(dishes)
    .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
    .where(and(...where));

  // 1. text match (before safety, so we can tell the user "it exists but isn't safe for you")
  const tokens = queryTokens(input.query);
  let matched = rows.map((row) => ({
    ...row,
    score: tokens.length ? queryScore(tokens, row.d.name, row.r.cuisine, row.r.name) : 0,
  }));
  if (tokens.length) matched = matched.filter((m) => m.score > 0);

  // 2. safety: diet + allergens, enforced here in code
  let hiddenForAllergen = 0;
  let hiddenForDiet = 0;
  const safe = matched.filter(({ d }) => {
    const allergenHit = allergenConflicts(d.allergens, avoid).length > 0;
    const dietOk = dietAllows(diet, { vegType: d.vegType, jainFriendly: d.jainFriendly });
    if (allergenHit) hiddenForAllergen++;
    else if (!dietOk) hiddenForDiet++;
    return !allergenHit && dietOk;
  });

  // 3. delivery time
  const withEta = safe
    .map((m) => ({ ...m, eta: dishEta(m.d, m.r, user) }))
    .filter((m) => input.max_eta_minutes === undefined || m.eta <= input.max_eta_minutes);

  // 4. group by restaurant
  const byRestaurant = new Map<string, { r: (typeof withEta)[number]["r"]; best: number; dishes: typeof withEta }>();
  for (const m of withEta) {
    const g = byRestaurant.get(m.r.id) ?? { r: m.r, best: 0, dishes: [] };
    g.best = Math.max(g.best, m.score);
    g.dishes.push(m);
    byRestaurant.set(m.r.id, g);
  }

  const results = [...byRestaurant.values()]
    .sort((a, b) => b.best - a.best || b.r.rating - a.r.rating)
    .slice(0, input.limit ?? 10)
    .map((g) => {
      const top = g.dishes
        .sort((a, b) => b.score - a.score || b.d.rating - a.d.rating || a.d.price - b.d.price)
        .slice(0, 3);
      return {
        ...restaurantDto(g.r),
        eta_minutes_min: Math.min(...g.dishes.map((x) => x.eta)),
        matching_dish_count: g.dishes.length,
        matching_dishes: top.map((x) => dishDto(x.d, x.eta)),
      };
    });

  const notes: string[] = [];
  const unchecked = uncheckedAllergensNote([...user.allergens, ...(input.avoid_allergens ?? [])]);
  if (unchecked) notes.push(unchecked);
  if (tokens.length && matched.length === 0) {
    notes.push(`No dish or restaurant in ${city} matches "${input.query}". Try a cuisine or other filters.`);
  }
  if (hiddenForAllergen) notes.push(`${hiddenForAllergen} matching dishes hidden: they contain allergens this user avoids (${avoid.join(", ")}).`);
  if (hiddenForDiet) notes.push(`${hiddenForDiet} matching dishes hidden: not suitable for a ${diet} diet.`);
  if (city !== user.city) notes.push(`Searching ${city}, but the user's delivery city is ${user.city}; orders there are not possible.`);
  if (results.length === 0 && notes.length === (unchecked ? 1 : 0)) notes.push("No restaurants match all the filters.");

  return {
    results,
    applied_filters: {
      city,
      diet,
      avoid_allergens: avoid,
      cuisine: input.cuisine ?? null,
      max_price: input.max_price ?? null,
      min_rating: input.min_rating ?? null,
      max_eta_minutes: input.max_eta_minutes ?? null,
      min_spice: input.min_spice ?? null,
      max_spice: input.max_spice ?? null,
      open_only: input.open_only !== false,
    },
    hidden_unsafe_matches: hiddenForAllergen + hiddenForDiet,
    notes,
  };
}

export async function getMenu(user: UserCtx, input: MenuInput) {
  const db = getDb();
  const [r] = await db.select().from(restaurants).where(eq(restaurants.id, input.restaurant_id.toUpperCase())).limit(1);
  if (!r) throw new DomainError("NOT_FOUND", `No restaurant with id ${input.restaurant_id}`);
  const rows = await db.select().from(dishes).where(eq(dishes.restaurantId, r.id)).orderBy(dishes.id);

  const avoid = effectiveAvoid(user, input.avoid_allergens);
  const userFacts = { diet: user.diet, allergens: avoid, city: user.city };
  const rFacts = restaurantFacts(r);

  // Restaurant-level problems (closed, other city) apply to every dish: report them once.
  const restaurantProblems = unsafeReasons(
    { id: "", name: "", vegType: "veg", jainFriendly: true, allergens: [], price: 0, prepMinutes: 0, spiceLevel: 0 },
    rFacts,
    userFacts,
  ).map(describeReason);

  type MenuDish = DishDto & { safe_for_user: boolean; unsafe_reasons: string[] };
  const all: MenuDish[] = rows.map((d) => {
    const dishLevel = unsafeReasons(dishFacts(d), { ...rFacts, isOpen: true, city: user.city }, userFacts);
    return {
      ...dishDto(d, dishEta(d, r, user)),
      safe_for_user: dishLevel.length === 0,
      unsafe_reasons: dishLevel.map(describeReason),
    };
  });
  const visible = input.include_unsafe ? all : all.filter((d) => d.safe_for_user);

  return {
    restaurant: restaurantDto(r),
    can_order: restaurantProblems.length === 0,
    cannot_order_reasons: restaurantProblems,
    dishes: visible,
    unsafe_count: all.filter((d) => !d.safe_for_user).length,
    hidden_unsafe_count: all.length - visible.length,
  };
}
