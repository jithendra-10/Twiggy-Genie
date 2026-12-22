/**
 * Runs once when the server starts. Prefer IPv4 for outgoing fetches: on networks with broken IPv6,
 * Node's default lookup order made calls to Neon and Gemini hang for 10-30 s or fail.
 * Also allow 2.5 s per connection attempt: Node's default of 250 ms is shorter than a normal
 * India -> us-east-1 connect (240-300 ms), so database calls failed at random in local dev.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const dns = await import("node:dns");
    dns.setDefaultResultOrder("ipv4first");
    const net = await import("node:net");
    net.setDefaultAutoSelectFamilyAttemptTimeout(2500);
  }
}
