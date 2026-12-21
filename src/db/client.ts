import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// neon-http: one HTTP round trip per query, ideal for serverless cold starts.
// No interactive transactions: multi-step writes use single atomic statements
// (UPDATE ... RETURNING) or db.batch([...]), which runs as one transaction.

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
