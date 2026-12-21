import type { Diet, DishFacts } from "./types";

/**
 * Does this diet allow this dish?
 * veg        -> veg only
 * jain       -> veg AND marked jain_friendly
 * eggetarian -> veg or egg
 * nonveg     -> anything
 */
export function dietAllows(diet: Diet, dish: Pick<DishFacts, "vegType" | "jainFriendly">): boolean {
  switch (diet) {
    case "veg":
      return dish.vegType === "veg";
    case "jain":
      return dish.vegType === "veg" && dish.jainFriendly;
    case "eggetarian":
      return dish.vegType === "veg" || dish.vegType === "egg";
    case "nonveg":
      return true;
  }
}

const DIET_ALIASES: Record<string, Diet> = {
  veg: "veg",
  vegetarian: "veg",
  "pure veg": "veg",
  jain: "jain",
  eggetarian: "eggetarian",
  "egg": "eggetarian",
  ovo: "eggetarian",
  nonveg: "nonveg",
  "non-veg": "nonveg",
  "non veg": "nonveg",
  "non-vegetarian": "nonveg",
};

/** Parse loose diet input; returns undefined if unrecognised. */
export function parseDiet(input: string): Diet | undefined {
  return DIET_ALIASES[input.trim().toLowerCase()];
}

/** Rank: a stricter diet has a lower number. Used so requests can only tighten, never loosen. */
const STRICTNESS: Record<Diet, number> = { jain: 0, veg: 1, eggetarian: 2, nonveg: 3 };

/** The stricter of two diets (profile is the floor; a request may tighten it). */
export function stricterDiet(a: Diet, b: Diet): Diet {
  return STRICTNESS[a] <= STRICTNESS[b] ? a : b;
}
