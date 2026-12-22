"use client";
import { useState } from "react";
import { mealAt } from "@/domain/meals";

/** "What's good for dinner?" on the empty chat. Rendered only in the browser, after the profile has loaded. */
export function MealShortcut({ onPick }: { onPick: (text: string) => void }) {
  const [meal] = useState(() => mealAt(new Date()));
  return (
    <button onClick={() => onPick(meal.ask)} className="rounded-full border border-orange-400 bg-orange-50 px-3 py-1.5 text-sm font-medium hover:bg-orange-100">
      {meal.ask}
    </button>
  );
}
