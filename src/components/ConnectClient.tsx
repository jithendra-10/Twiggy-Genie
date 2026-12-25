"use client";
import { useState } from "react";
import { api, type ApiError } from "@/lib/client";
import { mcpClients } from "@/lib/mcp-clients";

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      type="button"
      className="shrink-0 rounded border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
      onClick={async () => {
        setState(await navigator.clipboard.writeText(text).then(() => "copied" as const, () => "failed" as const));
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Select and copy" : label}</span>
    </button>
  );
}

/** Create a token, then follow the steps for one tool with the token already filled in. */
export function ConnectClient() {
  const [token, setToken] = useState<string>();
  const [error, setError] = useState<string>();
  const [clientId, setClientId] = useState("claude-desktop");
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const clients = mcpClients(origin, token);
  const client = clients.find((c) => c.id === clientId) ?? clients[0];

  const create = async () => {
    setError(undefined);
    try {
      setToken((await api<{ token: string }>("/api/tokens", { method: "POST", json: { label: "settings" } })).token);
    } catch (e) {
      setError((e as ApiError).message ?? "Could not create a token. Try again.");
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold">Order from your own AI tool</h2>
        <p className="mt-1 text-sm text-zinc-600">Connect Claude, Cursor, Codex or another MCP client. It orders as you, with the same diet, allergy and confirmation rules.</p>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-medium">1. Create a token</h3>
        {token ? (
          <>
            <div className="flex items-start gap-2 rounded-lg bg-zinc-100 p-3">
              <code className="min-w-0 flex-1 break-all text-xs">{token}</code>
              <CopyButton text={token} label="Copy token" />
            </div>
            <p className="text-sm text-amber-800">Copy it now. We keep only a fingerprint of it, so it can&apos;t be shown again after you leave this page. It works for 90 days. Treat it like a password.</p>
          </>
        ) : (
          <>
            <button onClick={() => void create()} className="self-start rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700">
              Create token
            </button>
            <p className="text-sm text-zinc-600">It is shown once and filled into the steps below. Lost an old one? Create another; the old one keeps working until it expires.</p>
          </>
        )}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="font-medium">2. Add Twiggy to your tool</h3>
        <div role="group" aria-label="Your tool" className="flex flex-wrap gap-2">
          {clients.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === client.id}
              onClick={() => setClientId(c.id)}
              className={`rounded-full border px-3 py-1.5 text-sm ${c.id === client.id ? "border-orange-600 bg-orange-50 font-medium text-orange-800" : "border-zinc-300 bg-white hover:border-orange-400"}`}
            >
              {c.name}
            </button>
          ))}
        </div>
        {!token && <p className="text-sm text-zinc-600">Create the token first, or replace <code>&lt;token&gt;</code> yourself.</p>}
        <ol className="flex list-decimal flex-col gap-4 pl-5 text-sm text-zinc-700">
          {client.steps.map((s) => (
            <li key={s.text}>
              {s.text}
              {s.code && (
                <div className="mt-2 rounded-lg bg-zinc-900 p-3">
                  <div className="mb-2 flex justify-end"><CopyButton text={s.code} /></div>
                  <pre className="overflow-x-auto text-xs text-zinc-100">{s.code}</pre>
                </div>
              )}
            </li>
          ))}
        </ol>
        {client.note && <p className="text-sm text-zinc-600">{client.note}</p>}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="font-medium">3. Try it</h3>
        <p className="text-sm text-zinc-700">Ask: &ldquo;Use Twiggy to find me a dinner under ₹300, and show me a preview before you order.&rdquo;</p>
      </div>
    </section>
  );
}
