"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

const PRESETS = [
  { id: "veg", label: "Veg, peanut allergy", sub: "Bengaluru · ₹500" },
  { id: "jain", label: "Jain, no dairy", sub: "Mumbai · ₹400" },
  { id: "nonveg", label: "Non-veg, shellfish allergy", sub: "Chennai · ₹800" },
];

export function DemoButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          disabled={busy !== null}
          onClick={async () => {
            setBusy(p.id);
            try {
              await api("/api/auth/demo", { method: "POST", json: { preset: p.id } });
              router.push("/genie");
            } catch {
              setBusy(null);
            }
          }}
          className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-left transition hover:border-orange-400 disabled:opacity-60"
        >
          <div className="font-semibold text-zinc-900">{busy === p.id ? "Setting up…" : p.label}</div>
          <div className="text-sm text-zinc-500">{p.sub}</div>
        </button>
      ))}
    </div>
  );
}
