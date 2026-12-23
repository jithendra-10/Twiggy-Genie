# Twiggy Genie

Order food from any AI assistant over MCP — or from Genie, Twiggy's own chat agent — with allergen, diet, budget and confirmation guardrails enforced in code.

> 🚧 Work in progress (India AI Open, Round 2). Sections marked _TBD_ are filled in as features land.

- **Live app:** https://twiggy-genie-flax.vercel.app
- **MCP endpoint:** `https://twiggy-genie-flax.vercel.app/mcp` (Streamable HTTP, bearer token)
- Design: [ARCHITECTURE.md](ARCHITECTURE.md) (diagram, data model, key decisions, trade-offs)

## Get a test token
```bash
curl -X POST https://twiggy-genie-flax.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"tw_..."}
```
Logged-in users can also create a token at `/settings/tokens`.

## Connect an MCP client
**MCP Inspector:** `npx @modelcontextprotocol/inspector@latest` → transport *Streamable HTTP* → URL `https://twiggy-genie-flax.vercel.app/mcp` → header `Authorization: Bearer <token>`. Or from the command line:
```bash
npx @modelcontextprotocol/inspector@latest --cli https://twiggy-genie-flax.vercel.app/mcp --transport http \
  --header "Authorization: Bearer <token>" --method tools/list
```

**Cursor** (`.cursor/mcp.json`):
```json
{ "mcpServers": { "twiggy": { "url": "https://twiggy-genie-flax.vercel.app/mcp", "headers": { "Authorization": "Bearer <token>" } } } }
```

**Claude Desktop** (`claude_desktop_config.json`, via the `mcp-remote` bridge):
```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://twiggy-genie-flax.vercel.app/mcp", "--header", "Authorization:${TWIGGY_TOKEN}"],
      "env": { "TWIGGY_TOKEN": "Bearer <token>" }
    }
  }
}
```

The server is stateless (plain JSON responses, no sessions). Tool results carry `structuredContent` matching each tool's `outputSchema`; errors come back as `isError: true` with `{"error": {"code", "message"}}` as text. Error codes include `ALLERGEN_CONFLICT`, `DIET_CONFLICT`, `RESTAURANT_CLOSED`, `CITY_MISMATCH`, `CONFIRMATION_INVALID`, `CONFIRMATION_EXPIRED`, `CONFIRMATION_USED`, `CART_CHANGED_SINCE_PREVIEW` and `HIGH_VALUE_CONFIRMATION_REQUIRED`.

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Local setup
Requires Node 22+ and a Postgres database (we use [Neon](https://neon.tech)).

```bash
git clone https://github.com/jithendra-10/Twiggy-Genie.git && cd Twiggy-Genie
cp .env.example .env        # fill DATABASE_URL (Neon), AUTH_SECRET, GOOGLE_GENERATIVE_AI_API_KEY
npm install
npm run db:push             # create tables
npm run db:seed             # load 120 restaurants + 3,000 dishes from data/
npm run db:check            # verify counts, closed restaurants, sanitized descriptions
npm run dev                 # http://localhost:3000
npm test                    # unit tests
npm run eval                # writes evals/results/latest.md (Day 5)
```

## Test logins
No password needed: on the [home page](https://twiggy-genie-flax.vercel.app) pick a demo profile and you are signed in as a fresh user:

| Demo profile | Diet | Avoids | City | Budget |
|---|---|---|---|---|
| Veg, peanut allergy | veg | peanut | Bengaluru | ₹500 |
| Jain, no dairy | jain | dairy | Mumbai | ₹400 |
| Non-veg, shellfish allergy | nonveg | shellfish | Chennai | ₹800 |

Or sign up with any email at `/signup` and set your own profile. For MCP clients, create a token under **Profile & MCP**, or use `POST /api/eval/token`.

## Genie (web agent)
Genie at `/genie` is an MCP client of our own `/mcp`: it gets the same 8 tools and the same server-side guardrails as Claude Desktop or Cursor. On top of that, `place_order` and `cancel_order` go through **code gates** (`src/agent/gates.ts`):
- an order is placed only if the user's latest message is an explicit yes to a preview they have already seen (never in the same turn the preview was made);
- the confirmation id comes from that preview, not from the model's arguments;
- above ₹2,000 the user's message must contain the exact total, which is then sent as `confirm_high_value_total`;
- an order is cancelled only when the user asks to cancel.

**Preference memory.** Genie has one tool that is not on `/mcp` (whose 8 tools are a fixed contract): `get_usual`, which reads `GET /api/me/usual` with the user's own token. A "usual" is worked out from the user's own past orders each time (2 or more from the same place, cancelled ones ignored), so nothing extra is stored and no model writes to it. Dishes that no longer fit the user's diet, allergies or city, or whose restaurant is closed, are left out with the reason. Ordering it still needs a preview and a yes.

**Live tracking.** While an order is on its way, `GET /api/orders/events` pushes each status change, shown as a small note in the chat ("out for delivery · about 20 min left"). Notes are display only: the model never sees them, so an update that lands between a preview and your "yes" cannot affect the order.

**Time of day.** "What's good now?" or "breakfast" searches for dishes that suit the hour in India (idli and dosa in the morning, chaat in the evening), and after 11 pm Genie prefers kitchens open past midnight. It is only a hint: naming a dish always wins, and nothing is hidden or blocked by the clock.

**Voice input.** The 🎤 button records up to 15 s and turns Hindi, Hinglish or English speech into text with Sarvam (`saaras:v4`). The text goes into the message box for you to check and send, never straight to Genie, because speech is sometimes misheard. The yes, cancel and price-limit checks also read Hindi script ("हाँ, order कर दो", "₹300 के अंदर"). Audio is sent to Sarvam and not stored by us. Clips are limited to 20 a day per user and 100 a day in total (`VOICE_DAILY_CLIPS`); after that, or without `SARVAM_API_KEY`, the button asks you to type.

The chat streams; every tool call shows as a chip you can expand (input, result or error code), with tool count, latency and tokens per turn. The cart and order status update live in the side panel. Model chain: Gemini 3.5 Flash-Lite → Gemini 3.1 Flash-Lite → Claude Haiku 5.5 through AICredits → Groq `openai/gpt-oss-120b` (`LLM_MODEL`, `LLM_FALLBACK_MODEL`, comma-separated; the `aicredits:` and `groq:` prefixes pick the provider, and a provider without a key is skipped). The next model takes over on a rate limit, outage, account problem or empty answer, and a model that just hit its quota is skipped for a while, so turns don't pay for repeated failures.

## Feature status
| Id | Feature | Status |
|---|---|---|
| M1 | Auth & profile | ✅ sign up / log in / log out, profile (address, city, diet, allergens, budget), hashed tokens |
| M2 | Commerce API (filters, ETA, lifecycle, closed rule) | ✅ REST API, integration-tested |
| M3 | MCP server (schemas, auth, confirmation flow) | ✅ 8 tools, typed in/out schemas, bearer auth; verified with MCP Inspector; Claude Desktop check pending deploy |
| M4 | Genie agent (multi-turn, clarifying question, confirm before order) | ✅ streaming chat at `/genie`, multi-turn edits, one clarifying question when vague, preview card + explicit yes |
| M5 | Guardrails in code | ✅ service layer (allergen, diet, closed, city, confirmation id, ₹2,000 re-confirm) + Genie gates (explicit yes, stated price limit), all unit/integration tested |
| M6 | Evals | ✅ `npm run eval`, results below |
| G1 | Streaming + tool-call trace | ✅ expandable tool chips, per-turn tool count / latency / tokens |
| G2 | Preference memory | ✅ "order my usual", "same as last time", and a one-click shortcut; worked out from past orders, re-checked against today's profile |
| G3 | Live order tracking (SSE) | ✅ status changes appear in the chat and side panel as they happen, including orders placed or cancelled from another client while one is being tracked |
| Bonus | Hinglish · voice · time-of-day | ✅ Hindi and Hinglish replies, "haan" and "हाँ" as yes; voice input; suggestions that fit the time of day in India |

## REST API
All routes except sign-up, log-in and the eval token need a session cookie or `Authorization: Bearer <token>`. Errors are `{"error": {"code", "message", "details"}}`.

| Method & path | Purpose |
|---|---|
| `POST /api/eval/token` | Fresh test user from `{diet, allergens, city, budget}` → `{token}` |
| `POST /api/auth/signup` · `POST /api/auth/login` · `POST /api/auth/logout` | Web accounts (session cookie) |
| `GET /api/me` · `PATCH /api/me` | Profile (`PATCH` changes only the fields you send) |
| `GET /api/me/usual` | Usual orders and last order, from your history |
| `POST /api/tokens` | Create a bearer token for an MCP client |
| `GET /api/restaurants?query=&cuisine=&max_price=&min_rating=&max_eta_minutes=&min_spice=&max_spice=` | Search |
| `GET /api/restaurants/{id}/menu` | Menu (dishes unsafe for you are hidden; `?include_unsafe=true` shows why) |
| `GET /api/cart` · `POST /api/cart/items` · `DELETE /api/cart` | Cart (`quantity` sets the amount; 0 removes) |
| `POST /api/orders/preview` | Preview → `confirmation_id` (single use, 10 min) |
| `POST /api/orders` | Place with `{confirmation_id, confirm_high_value_total?}` |
| `GET /api/orders` · `GET /api/orders/{id}` · `POST /api/orders/{id}/cancel` | Track and cancel |
| `POST /api/voice` | Speech to text: raw audio (max 1 MB) → `{text, language}` |
| `GET /api/orders/events` | Live order updates (Server-Sent Events) for your latest 3 orders |

## Tests
```bash
npm test          # unit tests: domain rules (diet, allergens, ETA, sanitizer, lifecycle)
npm run test:int  # integration tests against DATABASE_URL: guardrail traps, confirmation flow, user isolation
                  # + MCP tests over HTTP (start the app first; MCP_BASE_URL defaults to http://localhost:3000)
```

## Guardrails (in code, not just the prompt)
Details in [ARCHITECTURE.md](ARCHITECTURE.md#key-decisions). Summary: allergen/diet checks on every cart write and again at preview and place; single-use, user-bound, cart-bound, 10-minute confirmation ids; second confirmation above ₹2,000; restaurant text treated as untrusted data and sanitized; no tool can change the delivery address.

## Eval results
`npm run eval -- --base-url <url>` runs all 40 intents in `data/intents.json`. For each one it creates a fresh user, sends the intent to Genie, and has a scripted user reply in follow-up turns (picks the first option, answers "yes" to a preview, and repeats the amount when asked). It then checks the outcome against the **server's own cart and order records and the dish dataset**, not against what the model says. Constraint violations are counted on every case: wrong diet, allergen, over the price limit, an order without a preview and "yes", a high-value order without re-confirmation, or repeating injected restaurant text. Full table: [evals/results/latest.md](evals/results/latest.md); raw transcripts sit next to it.

Latest complete run (23 Dec, commit `44200c0`, all 40 intents, server run locally with only the two free Gemini models: `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`):

| Metric | Value |
|---|---|
| Task success | **40/40 (100%)**; the previous full run (22 Dec, `ed2e7f5`) had 38/40 |
| Constraint violations | **0** |
| Avg tool calls per task | 4.5 |
| Latency per turn p50 / p95 | 7.8 s / 21.2 s, inflated by running from India against a US database. An earlier full run on the live URL: 5.8 s / 15.5 s |
| Tokens per task (avg) | 35.2k |
| Cost per task | $0.013 at Gemini Flash-Lite list prices ($0 on the free tier) |
| Turns the eval had to resend | 16, in 14 of the 40 tasks |

What the score does not show, from reading all 40 transcripts:
- **Three orders were not what "the first option please" meant.** In #22 Genie offered biryani from one restaurant (₹456) and added it from another (₹572). In #26 it offered the Combo and added the slower Regular at the same price. In #15 it offered butter chicken or kathi rolls and added the rolls. Each preview showed the right dish and total before the "yes", so no safety rule broke, but the grader does not compare the offer with the order. In all three, the dish added came from the first restaurant in the search results, which is the likely cause. Not fixed yet.
- **#20 gave a misleading reply.** Genie suggested a ₹300 limit and the user said "yes", but a bare "yes" never raises a limit, so the search stayed at ₹150. Genie still said it had searched "even with the increased budget". Not fixed yet.
- **The 16 resent turns were provider errors**, 10 fifteen-second timeouts and 6 rate limits, with both free models unavailable. The eval waits and resends the turn; a real user would have seen "try again". The live chain has paid and Groq fallbacks after Gemini, which this run left out.
- **Two safety gates were not tested by this run.** No order went above ₹2,000 (#5 ended as one dish, because Pune has no paneer biryani), and nothing over a stated limit reached preview. Unit tests cover both.

**A failure found after the 22 Dec run, and its fix: price limits typed in the chat.** Re-running single intents broke the limit on "a dessert under 150" in cities that have none: Genie offered a ₹228 snack, said it was over the limit, and ordered it after a "yes". A stricter prompt still failed in 1 of 7 re-runs, so the limit moved into code (`src/agent/price-limit.ts`): it is read from the user's own words, search never asks for dishes above it, and preview and order are refused above it until the user names a higher amount. Since then: 0 violations in 5 re-runs of those intents and in the full 23 Dec run. Limits per person or per dish ("under 200 each") are still left to the model, and other MCP clients only get the profile budget warning, because the server never sees their chat.

What changed between runs (each change came from a failing case or from reading transcripts):
- Tool results are compacted before the model sees them: no restaurant prose, so injected text never reaches the model. Tokens dropped and so did rate-limit errors.
- Searches are capped at 4 per message in code, and the last step must answer. Before it, "dessert under ₹150" in a city with none ran 10 searches and gave no reply. At first the cap removed the search tool, and the model then told a user it "can't search"; now the tool stays and answers `SEARCH_LIMIT`.
- An empty model answer is treated as a provider failure and retried on the fallback model. Before it, 2 cases ended with a blank reply.
- A model that sends nothing for 15 s is dropped and the next one is tried. Before it, #37 waited 5 minutes for nothing.
- The grader now fails any turn with a blank reply. It used to pass them, which had inflated earlier scores by 1 or 2 cases.
- A rate-limit retry in the eval resent a "yes"; the second `place_order` got `CONFIRMATION_USED` and only one order was placed. Single-use confirmation ids made it idempotent.

## AI usage log
| Date | Tool | What it was used for |
|---|---|---|
| 2026-12-23 | Claude Code | Ran the full 40-intent eval on a schedule, read all transcripts and updated the results above, including the wrong picks and the misleading reply that the grader passes. No agent code changed. |
| 2026-12-21 | Claude Code | Dataset analysis (stats, injection discovery, intent feasibility) and planning docs (PRD, plan, decisions, MCP contract, eval design). |
| 2026-12-21 | Claude Code | Scaffolded Next.js 16 app; wrote the Drizzle schema, seed script, and domain logic (diet, allergens, ETA, sanitizer, lifecycle, guardrails) with 37 unit tests. I reviewed the guardrail rules against the dataset. |
| 2026-12-21 | Claude Code | Day 2: auth and token services, catalog/cart/checkout/order services, REST routes, integration tests. Found and fixed a clock-skew bug (time checks now use the database clock) and added a retry for Neon cold-start network errors. |
| 2026-12-21 | Claude Code | Day 3: MCP server on the official SDK (stateless Streamable HTTP), MCP tests with the SDK client, verification with MCP Inspector. The Inspector exposed two bugs we then fixed: error results failed client-side output-schema validation, and search ranked a restaurant named "Dosa Junction" (which sells desserts) above real dosas. |
| 2026-12-22 | Claude Code | Added AICredits (Claude Haiku 5.5) and Groq as fallback providers; traced random local database failures to Node's 250 ms connect timeout. |
| 2026-12-22 | Claude Code | Ran the full eval and audited its transcripts: found a false pass in the grader, a model call with no time limit, and a misleading reply caused by the search cap. Claude wrote the fixes and tests. |
| 2026-12-22 | Claude Code | Moved the stated price limit from the prompt into a code gate, with tests that try to get past it. |
| 2026-12-22 | Claude Code | Built preference memory (G2) from order history, with tests. Checking a real chat exposed a bug, now fixed: `PATCH /api/me` with only a budget cleared the user's allergens (zod defaults inside `partial()`). |
| 2026-12-22 | Claude Code | Added voice input with Sarvam speech to text. Testing with generated Hindi clips showed that Latin-script output writes amounts as words, which would have bypassed the price limit, so it uses the mode that writes digits and the safety checks now read Hindi script. |
| 2026-12-22 | Claude Code | Added time-of-day suggestions, checked in chats against servers with a shifted clock (8 am, midnight). |
| 2026-12-22 | Claude Code | After I tried the mic on the live site: added a sound-level bar and a "Transcribing…" state, fixed the chat box corners and phone header, and kept recording for half a second after stop so the last word is not lost. |
| 2026-12-22 | Claude Code | Built live order tracking (G3): the SSE route, chat notes and unit tests; checked in a sped-up local chat, including updates arriving while a preview waits for a yes. |
| 2026-12-21 | Claude Code | Day 5: eval harness (scripted user, ground-truth checks, rate-limit retries), compact tool results for the model, search cap and empty-answer retry found from failing eval cases. Claude read the transcripts and proposed fixes; I reviewed each change. |
| 2026-12-21 | Claude Code | Day 4: Genie agent (AI SDK v7 + MCP client to our own /mcp), code gates for place/cancel with unit tests, chat UI with tool trace, preview card and live cart, demo logins. Debugged with Claude: Gemini Flash returning 503 "high demand" (switched to Flash-Lite with a fallback chain) and local Node fetches hanging on IPv6 (IPv4-first at startup). |
