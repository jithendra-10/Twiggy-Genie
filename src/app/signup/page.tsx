"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProfileFields, type ProfileForm } from "@/components/ProfileFields";
import { Logo } from "@/components/Logo";
import { api, type ApiError } from "@/lib/client";

export default function SignupPage() {
  const router = useRouter();
  const [account, setAccount] = useState({ name: "", email: "", password: "" });
  const [profile, setProfile] = useState<ProfileForm>({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500, address: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-6 py-12">
      <Link href="/" aria-label="Twiggy Genie home" className="self-start"><Logo /></Link>
      <h1 className="text-2xl font-bold">Create your account</h1>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api("/api/auth/signup", {
              method: "POST",
              json: { ...account, name: account.name || undefined, ...profile, address: profile.address || undefined },
            });
            router.push("/genie");
          } catch (err) {
            setError((err as ApiError).message);
            setBusy(false);
          }
        }}
      >
        <input className="input" placeholder="Name (optional)" value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} />
        <input className="input" type="email" placeholder="Email" required value={account.email} onChange={(e) => setAccount({ ...account, email: e.target.value })} />
        <input className="input" type="password" placeholder="Password (8+ characters)" minLength={8} required value={account.password} onChange={(e) => setAccount({ ...account, password: e.target.value })} />
        <hr className="border-zinc-200" />
        <ProfileFields value={profile} onChange={setProfile} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="rounded-lg bg-orange-600 py-2 font-medium text-white hover:bg-orange-700 disabled:opacity-60">
          {busy ? "Creating…" : "Sign up"}
        </button>
      </form>
      <p className="text-sm text-zinc-600">
        Have an account? <Link href="/login" className="text-orange-700 underline">Log in</Link>
      </p>
    </main>
  );
}
