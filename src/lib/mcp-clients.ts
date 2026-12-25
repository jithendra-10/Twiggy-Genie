/** Setup steps for each MCP client, shown on the settings page. Pure data, so tests can check every snippet. */
export type Step = { text: string; code?: string };
export type McpClient = { id: string; name: string; steps: Step[]; note?: string };

export const TOKEN_PLACEHOLDER = "<token>";

const json = (value: unknown) => JSON.stringify(value, null, 2);

export function mcpClients(origin: string, token = TOKEN_PLACEHOLDER): McpClient[] {
  const url = `${origin}/mcp`;
  const headers = { Authorization: `Bearer ${token}` };
  return [
    {
      id: "claude-desktop",
      name: "Claude Desktop",
      steps: [
        { text: "Install Node.js 18 or newer (nodejs.org) if you don't have it." },
        { text: "In Claude Desktop open Settings → Developer → Edit Config. This shows the file claude_desktop_config.json; open it in a text editor." },
        {
          text: "Add twiggy inside mcpServers and save. If the file already has other settings, keep them and add only this part.",
          // Token in env, and no space after "Authorization:": Claude Desktop on Windows breaks arguments that contain spaces.
          code: json({
            mcpServers: {
              twiggy: { command: "npx", args: ["-y", "mcp-remote", url, "--header", "Authorization:${TWIGGY_TOKEN}"], env: { TWIGGY_TOKEN: headers.Authorization } },
            },
          }),
        },
        { text: "Quit Claude Desktop completely (on Windows also from the icon near the clock) and open it again." },
      ],
    },
    {
      id: "claude-code",
      name: "Claude Code",
      steps: [
        { text: "Run this in a terminal:", code: `claude mcp add --scope user --transport http twiggy ${url} --header "Authorization: Bearer ${token}"` },
        { text: "Check it. It should say Connected:", code: "claude mcp list" },
      ],
    },
    {
      id: "cursor",
      name: "Cursor",
      steps: [
        { text: "Open or create the file .cursor/mcp.json in your home folder (all projects) or in one project." },
        { text: "Add this and save. If the file already has servers, add only the twiggy part.", code: json({ mcpServers: { twiggy: { url, headers } } }) },
        { text: "Restart Cursor and check in its settings that twiggy is on." },
      ],
    },
    {
      id: "codex",
      name: "Codex",
      steps: [
        { text: "Save the token as an environment variable. On Windows:", code: `setx TWIGGY_TOKEN "${token}"` },
        { text: "On Mac or Linux, add this line to ~/.zshrc or ~/.bashrc:", code: `export TWIGGY_TOKEN="${token}"` },
        { text: "Open a new terminal and run:", code: `codex mcp add twiggy --url ${url} --bearer-token-env-var TWIGGY_TOKEN` },
        { text: "Restart Codex. In the terminal, codex mcp list should show twiggy." },
      ],
    },
    {
      id: "antigravity",
      name: "Antigravity",
      steps: [
        { text: "In the agent panel open … → MCP Servers → Manage MCP Servers → View raw config. This opens mcp_config.json." },
        { text: "Add this and save. If the file already has servers, add only the twiggy part.", code: json({ mcpServers: { twiggy: { serverUrl: url, headers } } }) },
        { text: "Refresh the MCP server list. twiggy should show 8 tools." },
      ],
      note: "The key is serverUrl here, not url as in Cursor.",
    },
    {
      id: "other",
      name: "Other tools",
      steps: [
        { text: "Any client that supports Streamable HTTP with a header works. Address:", code: url },
        { text: "Header:", code: `Authorization: Bearer ${token}` },
        {
          text: "To try the tools without an AI, list them with MCP Inspector:",
          code: `npx @modelcontextprotocol/inspector@latest --cli ${url} --transport http --header "Authorization: Bearer ${token}" --method tools/list`,
        },
        { text: "If a tool can only start local commands, use the Claude Desktop setup: it goes through the mcp-remote bridge." },
      ],
    },
  ];
}
