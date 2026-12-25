"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

const PRESETS = [
  { id: "veg", label: "Veg, peanut allergy", sub: "Bengaluru, ₹500" },
  { id: "jain", label: "Jain, no dairy", sub: "Mumbai, ₹400" },
  { id: "nonveg", label: "Non-veg, shellfish allergy", sub: "Chennai, ₹800" },
];

export function DemoButtons() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          disabled={busy !== null}
          onClick={async () => {
            setBusy(p.id);
            setFailed(false);
            try {
              await api("/api/auth/demo", { method: "POST", json: { preset: p.id } });
              router.push("/genie");
            } catch {
              setBusy(null);
              setFailed(true);
            }
          }}
          className="group flex items-center justify-between gap-3 rounded-2xl bg-brinjal px-5 py-3 text-left text-white transition-colors hover:bg-brinjal-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brinjal disabled:opacity-60"
        >
          <span>
            <span className="block font-semibold">{busy === p.id ? "Setting up your profile…" : p.label}</span>
            <span className="block text-sm text-white/75">{p.sub}</span>
          </span>
          <span aria-hidden="true" className="text-xl text-haldi transition-transform group-hover:translate-x-1 motion-reduce:transition-none">→</span>
        </button>
      ))}
      {failed && <p role="alert" className="text-sm font-medium text-red-800">The demo profile could not be created. Check your connection and try again.</p>}
    </div>
  );
}
