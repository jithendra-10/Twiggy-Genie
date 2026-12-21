/** Scripted conversation with Genie: npx tsx scripts/genie-chat.ts [base] -- "msg 1" "msg 2" ... */
import { chatTurn, describe } from "./genie-client";
import type { UIMessage } from "ai";

async function main() {
  const args = process.argv.slice(2);
  const sep = args.indexOf("--");
  const base = (sep > 0 ? args[0] : undefined) ?? "http://localhost:3000";
  const msgs = sep >= 0 ? args.slice(sep + 1) : args;
  const profile = JSON.parse(process.env.PROFILE ?? '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}');
  const { token } = await (await fetch(`${base}/api/eval/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile) })).json();
  const history: UIMessage[] = [];
  for (const text of msgs) {
    console.log(`\n👤 ${text}`);
    const { message, ms } = await chatTurn(base, token, history, text);
    console.log(describe(message), `\n  ⏱ ${ms} ms`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
