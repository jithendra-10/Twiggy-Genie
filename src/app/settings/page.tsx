"use client";
import { useState } from "react";
import { ConnectClient } from "@/components/ConnectClient";
import { Nav } from "@/components/Nav";
import { ProfileFields, type ProfileForm } from "@/components/ProfileFields";
import { api, type ApiError, type Profile } from "@/lib/client";
import { useProfile } from "@/lib/useProfile";

export default function SettingsPage() {
  const { profile, setProfile } = useProfile();
  if (!profile) return <main className="p-8 text-zinc-500">Loading…</main>;
  return <Settings profile={profile} onSaved={setProfile} />;
}

function Settings({ profile, onSaved }: { profile: Profile; onSaved: (p: Profile) => void }) {
  const [form, setForm] = useState<ProfileForm>({
    diet: profile.diet,
    allergens: profile.allergens,
    city: profile.city,
    budget: profile.budget,
    address: profile.address,
  });
  const [saved, setSaved] = useState<string | null>(null);

  return (
    <>
      <Nav email={profile.email} />
      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-6 py-10 lg:grid-cols-[2fr_3fr]">
        <section className="flex flex-col gap-4">
          <h1 className="text-xl font-bold">Your profile</h1>
          <p className="text-sm text-zinc-500">Genie and every MCP client enforce these on the server.</p>
          <form
            className="flex flex-col gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const { user } = await api<{ user: Profile }>("/api/me", { method: "PATCH", json: { ...form, address: form.address || undefined } });
                onSaved(user);
                setSaved("Saved.");
              } catch (err) {
                setSaved((err as ApiError).message);
              }
            }}
          >
            <ProfileFields value={form} onChange={(v) => { setForm(v); setSaved(null); }} />
            <button className="rounded-lg bg-orange-600 py-2 font-medium text-white hover:bg-orange-700">Save profile</button>
            {saved && <p className="text-sm text-zinc-600">{saved}</p>}
          </form>
        </section>

        <ConnectClient />
      </main>
    </>
  );
}
