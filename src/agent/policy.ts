/**
 * Per-step limits on Genie's tool loop, enforced in code (prepareStep):
 * - after MAX_SEARCHES searches in one turn, search is switched off: the model must answer
 *   with what it found ("not available, here is the closest option") instead of flailing;
 * - the last allowed step has no tools at all, so every turn ends with a reply.
 * Without this, Flash-Lite ran 10 searches for "dessert under ₹150" in a city with none and replied nothing.
 */
export const MAX_STEPS = 10;
export const MAX_SEARCHES = 4;

export type StepPolicy = { toolChoice?: "none"; activeTools?: string[] } | undefined;

export function stepPolicy(stepNumber: number, toolsCalledSoFar: string[], allTools: string[]): StepPolicy {
  if (stepNumber >= MAX_STEPS - 1) return { toolChoice: "none" };
  const searches = toolsCalledSoFar.filter((t) => t === "search_restaurants").length;
  if (searches >= MAX_SEARCHES) return { activeTools: allTools.filter((t) => t !== "search_restaurants") };
  return undefined;
}
