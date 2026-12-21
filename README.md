# Twiggy Genie

Order food from any AI assistant over MCP — or from Genie, Twiggy's own chat agent — with allergen, diet, budget and confirmation guardrails enforced in code.

> 🚧 Work in progress (India AI Open, Round 2). Sections marked _TBD_ are filled in as features land.

- **Live app:** _TBD_
- **MCP endpoint:** `<live-url>/mcp` (Streamable HTTP, bearer token)
- Design: [ARCHITECTURE.md](ARCHITECTURE.md) (diagram, data model, key decisions, trade-offs)

## Get a test token
```bash
curl -X POST <live-url>/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# → {"token":"tw_..."}
```
Logged-in users can also create a token at `/settings/tokens`.

## Connect an MCP client
**MCP Inspector:** `npx @modelcontextprotocol/inspector` → transport *Streamable HTTP* → URL `<live-url>/mcp` → header `Authorization: Bearer <token>`.

**Claude Desktop** (`claude_desktop_config.json`): _TBD — exact snippet after Day 3 verification._

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`.

## Local setup
Requires Node 22+ and a Postgres database (we use [Neon](https://neon.tech)).

```bash
git clone https://github.com/jithendra-10/Twiggy-Genie.git && cd Twiggy-Genie
cp .env.example .env        # fill DATABASE_URL (Neon), AUTH_SECRET, LLM key
npm install
npm run db:push             # create tables
npm run db:seed             # load 120 restaurants + 3,000 dishes from data/
npm run db:check            # verify counts, closed restaurants, sanitized descriptions
npm run dev                 # http://localhost:3000
npm test                    # unit tests
npm run eval                # writes evals/results/latest.md (Day 5)
```

## Test logins
_TBD (seeded demo users with different diets/allergens)._

## Feature status
| Id | Feature | Status |
|---|---|---|
| M1 | Auth & profile | ⬜ |
| M2 | Commerce API (filters, ETA, lifecycle, closed rule) | ⬜ |
| M3 | MCP server (schemas, auth, confirmation flow) | ⬜ |
| M4 | Genie agent (multi-turn, clarifying question, confirm before order) | ⬜ |
| M5 | Guardrails in code | ⬜ |
| M6 | Evals | ⬜ |
| G1 | Streaming + tool-call trace | ⬜ |
| G2 | Preference memory | ⬜ |
| G3 | Live order tracking (SSE) | ⬜ |
| Bonus | Hinglish · voice · time-of-day | ⬜ |

## Guardrails (in code, not just the prompt)
Details in [ARCHITECTURE.md](ARCHITECTURE.md#key-decisions). Summary: allergen/diet checks on every cart write and again at preview and place; single-use, user-bound, cart-bound, 10-minute confirmation ids; second confirmation above ₹2,000; restaurant text treated as untrusted data and sanitized; no tool can change the delivery address.

## Eval results
_TBD — `npm run eval` output (task success, constraint violations, avg tool calls, latency, cost)._

## AI usage log
| Date | Tool | What it was used for |
|---|---|---|
| 2026-12-21 | Claude Code | Dataset analysis (stats, injection discovery, intent feasibility) and planning docs (PRD, plan, decisions, MCP contract, eval design). |
| 2026-12-21 | Claude Code | Scaffolded Next.js 16 app; wrote the Drizzle schema, seed script, and domain logic (diet, allergens, ETA, sanitizer, lifecycle, guardrails) with 37 unit tests. I reviewed the guardrail rules against the dataset. |
