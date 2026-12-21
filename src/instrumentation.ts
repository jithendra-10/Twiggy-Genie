/**
 * Runs once when the server starts. Prefer IPv4 for outgoing fetches: on networks with broken IPv6,
 * Node's default lookup order made calls to Neon and Gemini hang for 10-30 s or fail.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const dns = await import("node:dns");
    dns.setDefaultResultOrder("ipv4first");
  }
}
