import Link from "next/link";
import { DemoButtons } from "@/components/DemoButtons";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-10 px-6 py-14">
      <section className="flex flex-col gap-4">
        <h1 className="text-4xl font-bold tracking-tight">
          <span className="text-orange-600">Twiggy</span> Genie
        </h1>
        <p className="text-lg text-zinc-600">
          Order food by chatting with Genie, or from any AI assistant over MCP. Your diet, allergens and budget are
          enforced by the server, and nothing is ordered until you say yes.
        </p>
        <div className="flex gap-3">
          <Link href="/signup" className="rounded-lg bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700">
            Sign up
          </Link>
          <Link href="/login" className="rounded-lg border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-50">
            Log in
          </Link>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Try it instantly with a demo profile</h2>
        <DemoButtons />
      </section>

      <section className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-5 text-sm text-zinc-700">
        <h2 className="font-semibold text-zinc-900">Use Twiggy from Claude Desktop, Cursor or MCP Inspector</h2>
        <p>
          MCP endpoint <code className="rounded bg-zinc-100 px-1">/mcp</code> (Streamable HTTP) with{" "}
          <code className="rounded bg-zinc-100 px-1">Authorization: Bearer &lt;token&gt;</code>. Create a token under{" "}
          <Link href="/settings" className="text-orange-700 underline">Profile &amp; MCP</Link>, or get a test token from{" "}
          <code className="rounded bg-zinc-100 px-1">POST /api/eval/token</code>.
        </p>
        <p>Tools: search_restaurants, get_menu, add_to_cart, view_cart, preview_order, place_order, track_order, cancel_order.</p>
      </section>
    </main>
  );
}
