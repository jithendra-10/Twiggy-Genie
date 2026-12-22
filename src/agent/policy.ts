/**
 * Limits on Genie's tool loop, enforced in code:
 * - after MAX_SEARCHES searches in one turn, search_restaurants answers SEARCH_LIMIT (see gateTools):
 *   the model must reply with what it found ("not available, here is the closest option");
 * - the last allowed step has no tools at all (prepareStep), so every turn ends with a reply.
 * Without this, Flash-Lite ran 10 searches for "dessert under ₹150" in a city with none and replied nothing.
 * The search tool stays visible after the limit: when we removed it, the model told users it could not search.
 */
export const MAX_STEPS = 10;
export const MAX_SEARCHES = 4;
export const SEARCH_LIMIT_MESSAGE =
  "Search limit for this message reached. Do not search again now. Reply using the results you already have: say plainly what is not available, and suggest the closest options that respect the user's limits or ask one short question.";

export type StepPolicy = { toolChoice: "none" } | undefined;

export function stepPolicy(stepNumber: number): StepPolicy {
  return stepNumber >= MAX_STEPS - 1 ? { toolChoice: "none" } : undefined;
}
