"use client";
import { useState } from "react";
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
  const [token, setToken] = useState<string | null>(null);
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const config = JSON.stringify({ mcpServers: { twiggy: { url: `${origin}/mcp`, headers: { Authorization: `Bearer ${token ?? "<token>"}` } } } }, null, 2);

  return (
    <>
      <Nav email={profile.email} />
      <main className="mx-auto grid w-full max-w-4xl flex-1 gap-8 px-6 py-10 md:grid-cols-2">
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

        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">Connect an MCP client</h2>
          <p className="text-sm text-zinc-600">
            Create a token for Claude Desktop, Cursor or MCP Inspector. It acts as you: same profile, same guardrails. Shown once.
          </p>
          <button
            className="self-start rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50"
            onClick={async () => setToken((await api<{ token: string }>("/api/tokens", { method: "POST", json: { label: "settings" } })).token)}
          >
            Create token
          </button>
          {token && <code className="break-all rounded-lg bg-zinc-100 p-3 text-xs">{token}</code>}
          <div className="text-sm text-zinc-600">Cursor (<code>.cursor/mcp.json</code>) or any client that supports remote MCP with headers:</div>
          <pre className="overflow-x-auto rounded-lg bg-zinc-900 p-3 text-xs text-zinc-100">{config}</pre>
        </section>
      </main>
    </>
  );
}
