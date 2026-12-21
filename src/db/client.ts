import { neon, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// neon-http: one HTTP round trip per query, ideal for serverless cold starts.
// No interactive transactions: multi-step writes use single atomic statements
// (UPDATE ... RETURNING) or db.batch([...]), which runs as one transaction.

/**
 * Retry only network-level failures ("fetch failed": connection refused/reset,
 * DNS, Neon compute waking from scale-to-zero). An HTTP response, even an
 * error one, is returned as-is: the query reached Postgres, so it is not retried.
 */
const RETRY_DELAYS_MS = [250, 750, 1500];

async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(input, init);
    } catch (err) {
      const isNetwork = err instanceof TypeError;
      if (!isNetwork || attempt >= RETRY_DELAYS_MS.length) throw err;
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
    }
  }
}

neonConfig.fetchFunction = fetchWithRetry;

function makeDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return drizzle(neon(url), { schema });
}

let _db: ReturnType<typeof makeDb> | undefined;

export function getDb() {
  _db ??= makeDb();
  return _db;
}

export type Db = ReturnType<typeof getDb>;
