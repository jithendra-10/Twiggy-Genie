/** The 7 allergen tokens used in the dataset. */
export const KNOWN_ALLERGENS = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;
export type Allergen = (typeof KNOWN_ALLERGENS)[number];

// Loose user words -> canonical tokens. "nuts" is ambiguous, so it maps to both
// nut allergens: over-avoiding is safe, under-avoiding is not.
const ALIASES: Record<string, Allergen[]> = {
  dairy: ["dairy"],
  milk: ["dairy"],
  lactose: ["dairy"],
  cheese: ["dairy"],
  paneer: ["dairy"],
  butter: ["dairy"],
  ghee: ["dairy"],
  cream: ["dairy"],
  gluten: ["gluten"],
  wheat: ["gluten"],
  maida: ["gluten"],
  soy: ["soy"],
  soya: ["soy"],
  soybean: ["soy"],
  peanut: ["peanut"],
  groundnut: ["peanut"],
  tree_nut: ["tree_nut"],
  treenut: ["tree_nut"],
  "tree nut": ["tree_nut"],
  almond: ["tree_nut"],
  cashew: ["tree_nut"],
  walnut: ["tree_nut"],
  pistachio: ["tree_nut"],
  nut: ["tree_nut", "peanut"],
  egg: ["egg"],
  shellfish: ["shellfish"],
  prawn: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
  lobster: ["shellfish"],
};

function singular(word: string): string {
  if (word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.endsWith("es") && /(sh|ch|x|s)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/**
 * Normalise free-form allergen words to canonical tokens.
 * Unknown words are returned separately so callers can report them, never dropped silently.
 */
export function normalizeAllergens(input: readonly string[]): { known: Allergen[]; unknown: string[] } {
  const known = new Set<Allergen>();
  const unknown: string[] = [];
  for (const raw of input) {
    const w = raw.trim().toLowerCase().replace(/[-\s]+/g, " ");
    if (!w) continue;
    const hit = ALIASES[w] ?? ALIASES[singular(w)] ?? ALIASES[w.replace(/ /g, "_")] ?? ALIASES[singular(w).replace(/ /g, "_")];
    if (hit) hit.forEach((a) => known.add(a));
    else unknown.push(raw);
  }
  return { known: [...known], unknown };
}

export const ALLERGY_WARNING = "Allergy warning:";
const MEANS_NONE = new Set(["none", "no", "nil", "na", "n/a", "nothing"]);

/**
 * A warning for allergens the menu data says nothing about ("mustard"), or null if all can be checked.
 * We can't filter for them, and saying nothing would look like a promise that the food is safe.
 */
export function uncheckedAllergensNote(avoid: readonly string[]): string | null {
  const words = normalizeAllergens(avoid).unknown.map((w) => w.trim().toLowerCase()).filter((w) => !MEANS_NONE.has(w));
  if (!words.length) return null;
  return `${ALLERGY_WARNING} the menu data has no information about ${[...new Set(words)].join(", ")}, so these dishes are NOT checked for it. Ask the restaurant before ordering.`;
}

/** Allergens present in the dish that the user must avoid. Empty = safe. */
export function allergenConflicts(dishAllergens: readonly string[], avoid: readonly string[]): string[] {
  const avoidSet = new Set(avoid);
  return dishAllergens.filter((a) => avoidSet.has(a));
}
