/** What people usually eat at this time of day in India. Only a hint for suggestions: it never hides or blocks a dish. */
export type Meal = {
  name: string;
  /** First IST hour of this meal; it lasts until the next one starts. */
  from: number;
  /** Search words for typical dishes that exist in the catalogue. */
  dishes: string;
  /** Shortcut on the empty chat. */
  ask: string;
};

export const MEALS: Meal[] = [
  { name: "breakfast", from: 5, dishes: "idli dosa upma vada paratha", ask: "What's good for breakfast?" },
  { name: "lunch", from: 11, dishes: "thali biryani khichdi chole rice", ask: "What's good for lunch?" },
  { name: "evening snack", from: 16, dishes: "chaat pav puri dabeli roll", ask: "What's good for an evening snack?" },
  { name: "dinner", from: 19, dishes: "biryani paneer dal curry thali", ask: "What's good for dinner?" },
  { name: "late night", from: 23, dishes: "noodles fried rice biryani roll", ask: "What's good late at night?" },
];

const IST_OFFSET_MS = 5.5 * 3_600_000;

export function mealAt(now: Date): Meal {
  const hour = new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
  return MEALS.findLast((m) => hour >= m.from) ?? MEALS[MEALS.length - 1]; // before 5 am it is still late night
}

/** "18:00-02:00" -> true: the kitchen closes after midnight. */
export function opensLate(openHours: string): boolean {
  const [open, close] = openHours.split("-");
  return !!close && close < open;
}
