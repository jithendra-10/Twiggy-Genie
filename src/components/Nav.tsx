"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { forgetChats } from "@/lib/chat-store";
import { api } from "@/lib/client";

export function Nav({ email }: { email?: string }) {
  const router = useRouter();
  return (
    <header className="flex items-center justify-between gap-3 whitespace-nowrap border-b border-zinc-200 bg-white px-3 py-3 sm:px-5">
      <Link href="/" className="text-lg font-bold text-orange-600">
        Twiggy <span className="text-zinc-900">Genie</span>
      </Link>
      <nav className="flex items-center gap-3 text-sm sm:gap-4 text-zinc-600">
        <Link href="/genie" className="hover:text-zinc-900">Chat</Link>
        <Link href="/settings" className="hover:text-zinc-900">Profile &amp; MCP</Link>
        {email && <span className="hidden text-zinc-400 sm:inline">{email.startsWith("eval_") ? "demo user" : email}</span>}
        <button
          className="rounded-md border border-zinc-300 px-2 py-1 hover:bg-zinc-50"
          onClick={async () => {
            await api("/api/auth/logout", { method: "POST" }).catch(() => {});
            forgetChats(window.localStorage);
            router.push("/");
          }}
        >
          Log out
        </button>
      </nav>
    </header>
  );
}
