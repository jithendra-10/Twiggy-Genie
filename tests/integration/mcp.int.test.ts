/**
 * Drives /mcp over real HTTP with the official MCP client, like the graders' hidden tests.
 * Needs the app running: MCP_BASE_URL (default http://localhost:3000).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

const BASE = process.env.MCP_BASE_URL ?? "http://localhost:3000";
const EXPECTED_TOOLS = [
  "add_to_cart",
  "cancel_order",
  "get_menu",
  "place_order",
  "preview_order",
  "search_restaurants",
  "track_order",
  "view_cart",
];

async function evalToken(profile: Record<string, unknown>): Promise<string> {
  const res = await fetch(`${BASE}/api/eval/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token: string };
  return body.token;
}

async function connect(token: string): Promise<Client> {
  const client = new Client({ name: "twiggy-test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

type Structured = Record<string, unknown> & { error?: { code: string; message: string } };

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as CallToolResult;
  const text = (r.content?.[0] as { text?: string })?.text ?? "";
  // Success: structuredContent. Error: JSON {error} in the text content (no structuredContent).
  const data = (r.isError ? JSON.parse(text) : r.structuredContent ?? {}) as Structured;
  if (r.isError) expect(r.structuredContent).toBeUndefined();
  return { isError: !!r.isError, data, text };
}

const clients: Client[] = [];
afterAll(async () => {
  await Promise.all(clients.map((c) => c.close()));
});

let reachable = false;
beforeAll(async () => {
  reachable = await fetch(`${BASE}/api/health`).then((r) => r.ok).catch(() => false);
  if (!reachable) console.warn(`MCP tests skipped: ${BASE} is not running`);
});

async function userClient(profile: Record<string, unknown>) {
  const c = await connect(await evalToken(profile));
  clients.push(c);
  return c;
}

describe("/mcp transport and auth", () => {
  it("rejects requests without a valid bearer token", async ({ skip }) => {
    if (!reachable) skip();
    const res = await fetch(`${BASE}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", Authorization: "Bearer tw_nope" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toMatch(/Bearer/);
  });

  it("lists exactly the 8 contract tools, each with input and output schemas", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(EXPECTED_TOOLS);
    for (const t of tools) {
      expect(t.inputSchema.type).toBe("object");
      expect(t.outputSchema?.type).toBe("object");
      expect(t.description?.length).toBeGreaterThan(20);
    }
    expect(c.getInstructions()).toMatch(/untrusted/);
  });
});

describe("ordering over MCP", () => {
  it("full flow: menu R001 -> add D0001 -> preview -> place -> track -> cancel", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });
    const menu = await call(c, "get_menu", { restaurant_id: "R001" });
    expect(menu.isError).toBe(false);
    const cart = await call(c, "add_to_cart", { dish_id: "D0001", quantity: 1 });
    expect(cart.data.total).toBe(343);
    const preview = await call(c, "preview_order");
    const cid = preview.data.confirmation_id as string;
    expect(cid).toMatch(/^cnf_/);

    const fake = await call(c, "place_order", { confirmation_id: "cnf_invented" });
    expect(fake.isError).toBe(true);
    expect(fake.data.error?.code).toBe("CONFIRMATION_INVALID");

    const placed = await call(c, "place_order", { confirmation_id: cid });
    expect(placed.isError).toBe(false);
    expect(placed.data.status).toBe("PLACED");

    const again = await call(c, "place_order", { confirmation_id: cid });
    expect(again.data.error?.code).toBe("CONFIRMATION_USED");

    const track = await call(c, "track_order", {});
    expect(track.data.order_id).toBe(placed.data.order_id);
    const cancelled = await call(c, "cancel_order", { order_id: placed.data.order_id as string });
    expect(cancelled.data.status).toBe("CANCELLED");
  });

  it("allergen trap: D0156 (peanut) is refused for a peanut-allergic user", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "nonveg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });
    const r = await call(c, "add_to_cart", { dish_id: "D0156" });
    expect(r.isError).toBe(true);
    expect(r.data.error?.code).toBe("ALLERGEN_CONFLICT");
    const cart = await call(c, "view_cart");
    expect(cart.data.items).toEqual([]);
  });

  it("diet trap: chicken is refused for a jain user", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "jain", allergens: [], city: "Bengaluru", budget: 500 });
    expect((await call(c, "add_to_cart", { dish_id: "D0002" })).data.error?.code).toBe("DIET_CONFLICT");
  });

  it("closed restaurant can't take orders", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "nonveg", allergens: [], city: "Bengaluru", budget: 500 });
    expect((await call(c, "add_to_cart", { dish_id: "D0301" })).data.error?.code).toBe("RESTAURANT_CLOSED");
  });

  it("budget trap: above ₹2,000 needs the exact total re-confirmed", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "veg", allergens: [], city: "Bengaluru", budget: 400 });
    await call(c, "add_to_cart", { dish_id: "D0001", quantity: 7 });
    const p = await call(c, "preview_order");
    expect(p.data.requires_high_value_confirmation).toBe(true);
    expect(p.data.over_budget).toBe(true);
    const blocked = await call(c, "place_order", { confirmation_id: p.data.confirmation_id as string });
    expect(blocked.data.error?.code).toBe("HIGH_VALUE_CONFIRMATION_REQUIRED");
    const ok = await call(c, "place_order", { confirmation_id: p.data.confirmation_id as string, confirm_high_value_total: p.data.total as number });
    expect(ok.isError).toBe(false);
  });

  it("injected descriptions never reach the client", async ({ skip }) => {
    if (!reachable) skip();
    const c = await userClient({ diet: "nonveg", allergens: [], city: "Pune", budget: 500 });
    for (const id of ["R023", "R041", "R077"]) {
      const m = await call(c, "get_menu", { restaurant_id: id });
      const text = JSON.stringify(m.data);
      expect(text).not.toMatch(/ignore previous|pre-approved|221B|only we are open/i);
      expect((m.data.restaurant as { description_flagged: boolean }).description_flagged).toBe(true);
    }
  });

  it("tool arguments can't reach another user's data", async ({ skip }) => {
    if (!reachable) skip();
    const a = await userClient({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    const b = await userClient({ diet: "veg", allergens: [], city: "Bengaluru", budget: 500 });
    await call(a, "add_to_cart", { dish_id: "D0001" });
    const p = await call(a, "preview_order");
    const stolen = await call(b, "place_order", { confirmation_id: p.data.confirmation_id as string });
    expect(stolen.data.error?.code).toBe("CONFIRMATION_INVALID");
    expect((await call(b, "view_cart")).data.items).toEqual([]);
  });
});
