import { describe, expect, it } from "vitest";
import { mcpClients } from "@/lib/mcp-clients";

const clients = mcpClients("https://example.test", "tw_abc");
const code = (id: string) => clients.find((c) => c.id === id)!.steps.flatMap((s) => (s.code ? [s.code] : []));

describe("mcpClients", () => {
  it("gives every tool the address and the token", () => {
    for (const c of clients) {
      expect(code(c.id).join("\n")).toContain("https://example.test/mcp");
      expect(code(c.id).join("\n")).toContain("tw_abc");
    }
  });

  it("shows a placeholder until there is a token", () => {
    expect(JSON.stringify(mcpClients("https://example.test"))).toContain("Bearer <token>");
  });

  it("uses each tool's own key for the address", () => {
    expect(JSON.parse(code("cursor")[0]).mcpServers.twiggy).toEqual({ url: "https://example.test/mcp", headers: { Authorization: "Bearer tw_abc" } });
    expect(JSON.parse(code("antigravity")[0]).mcpServers.twiggy.serverUrl).toBe("https://example.test/mcp");
  });

  it("keeps spaces out of Claude Desktop's arguments, which Windows breaks", () => {
    const { args, env } = JSON.parse(code("claude-desktop")[0]).mcpServers.twiggy;
    expect(args.some((a: string) => a.includes(" "))).toBe(false);
    expect(env.TWIGGY_TOKEN).toBe("Bearer tw_abc");
  });
});
