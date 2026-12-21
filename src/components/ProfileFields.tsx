"use client";
import { ALLERGENS, CITIES, DIETS } from "@/lib/client";

export type ProfileForm = { diet: string; allergens: string[]; city: string; budget: number; address: string };

export function ProfileFields({ value, onChange }: { value: ProfileForm; onChange: (v: ProfileForm) => void }) {
  const set = (patch: Partial<ProfileForm>) => onChange({ ...value, ...patch });
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Diet
        <select className="input" value={value.diet} onChange={(e) => set({ diet: e.target.value })}>
          {DIETS.map((d) => (
            <option key={d} value={d}>{d}</option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1 font-medium">Allergens to avoid</legend>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => {
            const on = value.allergens.includes(a);
            return (
              <button
                type="button"
                key={a}
                onClick={() => set({ allergens: on ? value.allergens.filter((x) => x !== a) : [...value.allergens, a] })}
                className={`rounded-full border px-3 py-1 ${on ? "border-red-400 bg-red-50 text-red-700" : "border-zinc-300 text-zinc-600"}`}
              >
                {a.replace("_", " ")}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">
          City
          <select className="input" value={value.city} onChange={(e) => set({ city: e.target.value })}>
            {CITIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Budget per order (₹)
          <input className="input" type="number" min={50} value={value.budget} onChange={(e) => set({ budget: Number(e.target.value) })} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Delivery address
        <input className="input" placeholder="e.g. 12 MG Road, Indiranagar" value={value.address} onChange={(e) => set({ address: e.target.value })} />
      </label>
    </div>
  );
}
