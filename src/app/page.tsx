import Link from "next/link";
import { DemoButtons } from "@/components/DemoButtons";
import { Logo } from "@/components/Logo";
import { MenuDemo } from "@/components/MenuDemo";

const REPO = "https://github.com/jithendra-10/Twiggy-Genie";
const TOOLS = ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"];

/** One real order, and the rule the server applies at each step. */
const STEPS = [
  { who: "you", says: "Something spicy under ₹300, no peanuts", title: "You ask", rule: "Dishes that break your diet, allergies or price limit are removed before Genie picks." },
  { who: "genie", says: "Mysore Masala Dosa from Sweet Corner 85, ₹272, 24 min. Shall I add it?", title: "Genie offers", rule: "Prices and delivery times come from the restaurant's menu, and wrong ones are corrected." },
  { who: "genie", says: "1 × Mysore Masala Dosa. Total ₹272, about 24 min. Reply yes to place it.", title: "You see the total", rule: "Change the cart after this and the preview no longer counts. You get a new one." },
  { who: "you", says: "yes", title: "You decide", rule: "Without your yes there is no order. Above ₹2,000 you also type the exact amount." },
];

const EXTRAS = [
  { say: "“Haan, order kar do”", means: "Hindi and Hinglish work, typed or spoken." },
  { say: "“Order my usual”", means: "Genie knows it from your past orders and checks it against today's profile." },
  { say: "“What's good now?”", means: "Idli in the morning, chaat in the evening." },
  { say: "“Where is my order?”", means: "Each status change also appears in the chat by itself." },
];

export default function Home() {
  return (
    <main className="flex-1 text-brinjal">
      <div className="bg-haldi">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Logo />
          <nav className="flex items-center gap-4 text-sm font-semibold">
            <Link href="/login" className="hover:underline">Log in</Link>
            <Link href="/signup" className="rounded-full border-2 border-brinjal px-4 py-1.5 hover:bg-brinjal hover:text-white">Sign up</Link>
          </nav>
        </header>

        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-24 lg:pt-12">
          <div className="flex flex-col gap-6">
            <h1 className="text-balance font-display text-[2.6rem] font-extrabold leading-[1.02] tracking-tight sm:text-6xl">
              Tell Genie what you crave. It knows what you can&rsquo;t eat.
            </h1>
            <p className="max-w-md text-lg">Order food by chatting here, or from Claude, Cursor and other AI apps. Nothing is ordered until you say yes.</p>
            <div className="max-w-md">
              <h2 className="mb-2 font-semibold">Start chatting as someone, no sign-up needed</h2>
              <DemoButtons />
            </div>
          </div>
          <MenuDemo />
        </section>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
        <h2 className="max-w-xl text-balance font-display text-3xl font-extrabold leading-tight sm:text-4xl">The AI does the talking. The server makes the rules.</h2>
        <ol className="mt-10 flex flex-col gap-8">
          {STEPS.map((s) => (
            <li key={s.title} className="grid items-center gap-3 md:grid-cols-[1.1fr_1fr] md:gap-14">
              <div className={`flex ${s.who === "you" ? "justify-end" : ""}`}>
                <p className={`max-w-sm rounded-3xl px-5 py-3 ${s.who === "you" ? "rounded-br-md bg-orange-600 text-white" : "rounded-bl-md bg-zinc-100"}`}>{s.says}</p>
              </div>
              <div>
                <h3 className="font-display text-xl font-bold">{s.title}</h3>
                <p className="max-w-md text-zinc-700">{s.rule}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-brinjal text-white">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <div className="flex flex-col items-start gap-5">
            <h2 className="text-balance font-display text-3xl font-extrabold leading-tight sm:text-4xl">Already talking to an AI? Order from there.</h2>
            <p className="max-w-md text-white/85">Twiggy is an MCP server, so Claude, Cursor, Codex and other tools can search, fill the cart and order for you. The same diet, allergy and preview rules apply.</p>
            <Link href="/settings" className="rounded-full bg-haldi px-5 py-2.5 font-semibold text-brinjal hover:bg-white">Get your token and setup steps</Link>
          </div>
          <dl className="flex min-w-0 flex-col gap-5 text-sm">
            <div>
              <dt className="text-white/70">Server address</dt>
              <dd className="mt-1 overflow-x-auto rounded-xl bg-white/10 px-4 py-3 font-mono">https://twiggy-genie-flax.vercel.app/mcp</dd>
            </div>
            <div>
              <dt className="text-white/70">Sign-in</dt>
              <dd className="mt-1 overflow-x-auto rounded-xl bg-white/10 px-4 py-3 font-mono">Authorization: Bearer &lt;token&gt;</dd>
            </div>
            <div>
              <dt className="text-white/70">Tools</dt>
              <dd className="mt-1 flex flex-wrap gap-x-4 gap-y-1 font-mono text-haldi">{TOOLS.map((t) => <span key={t}>{t}</span>)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
        <h2 className="font-display text-3xl font-extrabold sm:text-4xl">Things you can say</h2>
        <dl className="mt-8 grid gap-x-14 gap-y-7 sm:grid-cols-2">
          {EXTRAS.map((e) => (
            <div key={e.say}>
              <dt className="font-display text-2xl font-bold text-orange-700">{e.say}</dt>
              <dd className="text-zinc-700">{e.means}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="border-t border-zinc-200">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 px-5 py-6 text-sm text-zinc-600 sm:flex-row sm:px-8">
          <p>
            Built by <a href="https://github.com/jithendra-10" className="font-semibold text-brinjal hover:underline">Jithendra</a> for India AI Open. Restaurants are made up and no real food is delivered.
          </p>
          <p className="flex gap-4">
            <a href={REPO} className="hover:underline">Code on GitHub</a>
            <a href={`${REPO}/blob/main/ARCHITECTURE.md`} className="hover:underline">How it is built</a>
          </p>
        </div>
      </footer>
    </main>
  );
}
