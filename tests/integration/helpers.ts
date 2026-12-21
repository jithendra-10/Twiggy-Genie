import { inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orders, users } from "@/db/schema";
import { DomainError, type ErrorCode } from "@/domain/errors";
import type { City, Diet } from "@/domain/types";
import { createEvalUser } from "@/services/auth";
import { loadUser, type UserCtx } from "@/services/context";

const created: string[] = [];

export async function makeUser(p: { diet: Diet; allergens?: string[]; city?: City; budget?: number }) {
  const { userId, token } = await createEvalUser({
    diet: p.diet,
    allergens: p.allergens ?? [],
    city: p.city ?? "Bengaluru",
    budget: p.budget ?? 500,
  });
  created.push(userId);
  const ctx: UserCtx = await loadUser(userId);
  return { ctx, token };
}

/** Delete everything the tests created. Orders first: they reference previews. */
export async function cleanup() {
  if (!created.length) return;
  const db = getDb();
  await db.delete(orders).where(inArray(orders.userId, created));
  await db.delete(users).where(inArray(users.id, created));
  created.length = 0;
}

/** Assert that a promise rejects with a DomainError of this code. */
export async function expectCode(p: Promise<unknown>, code: ErrorCode) {
  try {
    await p;
  } catch (e) {
    if (e instanceof DomainError && e.code === code) return e;
    throw new Error(`expected ${code}, got ${e instanceof DomainError ? e.code : String(e)}`);
  }
  throw new Error(`expected ${code}, but it succeeded`);
}
