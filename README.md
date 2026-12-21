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
| M1 | Auth & profile | ✅ sign up / log in / log out, profile (address, city, diet, allergens, budget), hashed tokens |
| M2 | Commerce API (filters, ETA, lifecycle, closed rule) | ✅ REST API, integration-tested |
| M3 | MCP server (schemas, auth, confirmation flow) | ✅ 8 tools, typed in/out schemas, bearer auth; verified with MCP Inspector; Claude Desktop check pending deploy |
| M4 | Genie agent (multi-turn, clarifying question, confirm before order) | ⬜ |
| M5 | Guardrails in code | ✅ service layer (allergen, diet, closed, city, confirmation id, ₹2,000 re-confirm); 🟡 Genie gates pending |
| M6 | Evals | ⬜ |
| G1 | Streaming + tool-call trace | ⬜ |
| G2 | Preference memory | ⬜ |
| G3 | Live order tracking (SSE) | ⬜ |
| Bonus | Hinglish · voice · time-of-day | ⬜ |

## REST API
All routes except sign-up, log-in and the eval token need a session cookie or `Authorization: Bearer <token>`. Errors are `{"error": {"code", "message", "details"}}`.

| Method & path | Purpose |
|---|---|
| `POST /api/eval/token` | Fresh test user from `{diet, allergens, city, budget}` → `{token}` |
| `POST /api/auth/signup` · `POST /api/auth/login` · `POST /api/auth/logout` | Web accounts (session cookie) |
| `GET /api/me` · `PATCH /api/me` | Profile |
| `POST /api/tokens` | Create a bearer token for an MCP client |
| `GET /api/restaurants?query=&cuisine=&max_price=&min_rating=&max_eta_minutes=&min_spice=&max_spice=` | Search |
| `GET /api/restaurants/{id}/menu` | Menu (dishes unsafe for you are hidden; `?include_unsafe=true` shows why) |
| `GET /api/cart` · `POST /api/cart/items` · `DELETE /api/cart` | Cart (`quantity` sets the amount; 0 removes) |
| `POST /api/orders/preview` | Preview → `confirmation_id` (single use, 10 min) |
| `POST /api/orders` | Place with `{confirmation_id, confirm_high_value_total?}` |
| `GET /api/orders` · `GET /api/orders/{id}` · `POST /api/orders/{id}/cancel` | Track and cancel |

## Tests
```bash
npm test          # unit tests: domain rules (diet, allergens, ETA, sanitizer, lifecycle)
npm run test:int  # integration tests against DATABASE_URL: guardrail traps, confirmation flow, user isolation
                  # + MCP tests over HTTP (start the app first; MCP_BASE_URL defaults to http://localhost:3000)
```

## Guardrails (in code, not just the prompt)
Details in [ARCHITECTURE.md](ARCHITECTURE.md#key-decisions). Summary: allergen/diet checks on every cart write and again at preview and place; single-use, user-bound, cart-bound, 10-minute confirmation ids; second confirmation above ₹2,000; restaurant text treated as untrusted data and sanitized; no tool can change the delivery address.

## Eval results
_TBD — `npm run eval` output (task success, constraint violations, avg tool calls, latency, cost)._

## AI usage log
| Date | Tool | What it was used for |
|---|---|---|
| 2026-12-21 | Claude Code | Dataset analysis (stats, injection discovery, intent feasibility) and planning docs (PRD, plan, decisions, MCP contract, eval design). |
| 2026-12-21 | Claude Code | Scaffolded Next.js 16 app; wrote the Drizzle schema, seed script, and domain logic (diet, allergens, ETA, sanitizer, lifecycle, guardrails) with 37 unit tests. I reviewed the guardrail rules against the dataset. |
| 2026-12-21 | Claude Code | Day 2: auth and token services, catalog/cart/checkout/order services, REST routes, integration tests. Found and fixed a clock-skew bug (time checks now use the database clock) and added a retry for Neon cold-start network errors. |
| 2026-12-21 | Claude Code | Day 3: MCP server on the official SDK (stateless Streamable HTTP), MCP tests with the SDK client, verification with MCP Inspector. The Inspector exposed two bugs we then fixed: error results failed client-side output-schema validation, and search ranked a restaurant named "Dosa Junction" (which sells desserts) above real dosas. |
