"use client";
import { useState } from "react";

type Dish = { name: string; from: string; price: number; minutes: number; veg: boolean; peanut: boolean };

/** Real dishes from the Bengaluru catalogue (data/dishes.json); minutes = delivery to the city centre. */
const DISHES: Dish[] = [
  { name: "Mysore Masala Dosa", from: "Sweet Corner 85", price: 272, minutes: 24, veg: true, peanut: false },
  { name: "Dabeli", from: "Urban Junction 109", price: 115, minutes: 28, veg: true, peanut: true },
  { name: "Chettinad Chicken", from: "Sweet Corner 85", price: 409, minutes: 24, veg: false, peanut: false },
  { name: "Pani Puri", from: "Urban Junction 109", price: 92, minutes: 30, veg: true, peanut: false },
  { name: "Schezwan Fried Rice", from: "Royal Co 19", price: 286, minutes: 47, veg: true, peanut: false },
  { name: "Aloo Paratha", from: "Dosa Co 25", price: 341, minutes: 30, veg: true, peanut: false },
];

type Rule = "price" | "time" | "peanut" | "veg";

/** Why a dish is off the menu under these rules, or null if it can be served. */
function reasonAgainst(d: Dish, on: Record<Rule, boolean>): string | null {
  if (on.veg && !d.veg) return "not vegetarian";
  if (on.peanut && d.peanut) return "has peanut";
  if (on.price && d.price > 300) return "over ₹300";
  if (on.time && d.minutes > 30) return "too slow";
  return null;
}

/** Switch a rule off or on and see which dishes it keeps off the plate. */
export function MenuDemo() {
  const [on, setOn] = useState<Record<Rule, boolean>>({ price: true, time: true, peanut: true, veg: true });

  const rule = (id: Rule, text: string) => (
    <button
      type="button"
      aria-pressed={on[id]}
      onClick={() => setOn({ ...on, [id]: !on[id] })}
      className={`rounded-lg px-2 py-px font-semibold leading-7 underline decoration-dotted underline-offset-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brinjal ${
        on[id] ? "bg-leaf text-white decoration-white/60" : "bg-zinc-100 text-zinc-500 decoration-zinc-400"
      }`}
    >
      {text}
    </button>
  );

  return (
    <div className="rounded-3xl bg-white p-5 text-brinjal shadow-[0_10px_0_0_#3A1238] sm:p-7">
      <p className="text-lg leading-10">
        &ldquo;Something spicy {rule("price", "under ₹300")} that arrives {rule("time", "in 30 minutes")}, {rule("peanut", "no peanuts")}, {rule("veg", "I’m vegetarian")}&rdquo;
      </p>
      <ul className="mt-4" aria-live="polite">
        {DISHES.map((d) => {
          const reason = reasonAgainst(d, on);
          return (
            <li key={d.name} className="flex items-center justify-between gap-3 border-t border-zinc-200 py-2.5">
              <div className={`min-w-0 transition-opacity duration-300 ${reason ? "opacity-70" : ""}`}>
                <span className={`strike font-display text-lg font-bold leading-tight ${reason ? "struck" : ""}`}>{d.name}</span>
                <span className="block truncate text-sm text-zinc-600">
                  {d.from}, ₹{d.price}, {d.minutes} min
                </span>
              </div>
              <span className={`shrink-0 text-sm font-semibold ${reason ? "text-red-700" : "text-leaf"}`}>{reason ?? "Can order"}</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-zinc-600">Tap a green rule to switch it off and see what comes back.</p>
    </div>
  );
}
