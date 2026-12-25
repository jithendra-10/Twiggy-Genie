"use client";
import Link from "next/link";
import { useState } from "react";
import { DemoButtons } from "@/components/DemoButtons";
import { Logo } from "@/components/Logo";
import { api, openAsNewUser, type ApiError } from "@/lib/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-12">
      <Link href="/" aria-label="Twiggy Genie home" className="self-start"><Logo /></Link>
      <h1 className="text-2xl font-bold">Log in</h1>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api("/api/auth/login", { method: "POST", json: { email, password } });
            openAsNewUser("/genie");
          } catch (err) {
            setError((err as ApiError).message);
            setBusy(false);
          }
        }}
      >
        <input className="input" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <input className="input" type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className="rounded-lg bg-orange-600 py-2 font-medium text-white hover:bg-orange-700 disabled:opacity-60">
          {busy ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p className="text-sm text-zinc-600">
        New here? <Link href="/signup" className="text-orange-700 underline">Create an account</Link>
      </p>
      <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6">
        <h2 className="font-semibold">Or try a demo profile, no sign-up needed</h2>
        <DemoButtons />
      </section>
    </main>
  );
}
