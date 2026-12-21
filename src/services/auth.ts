/**
 * Accounts, passwords and tokens.
 *
 * One token mechanism for everything: web sessions (cookie) and MCP/API bearer
 * tokens are both random strings stored only as SHA-256 hashes in api_tokens.
 * Leaking the database does not leak usable tokens.
 */
import { randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { apiTokens, cityCentroids, profiles, users } from "@/db/schema";
import { normalizeAllergens } from "@/domain/allergens";
import { DomainError } from "@/domain/errors";
import { sha256Hex } from "@/domain/guardrails";
import type { City, Diet } from "@/domain/types";
import type { ProfileInput } from "@/contracts/inputs";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_TTL_DAYS = 7;
export const EVAL_TOKEN_TTL_DAYS = 30;
export const API_TOKEN_TTL_DAYS = 90;

// ---------- passwords (scrypt, built into Node) ----------

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, saltB64, keyB64] = stored.split("$");
  if (algo !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(expected, actual);
}

// ---------- tokens ----------

export async function createToken(userId: string, label: string, ttlDays: number): Promise<string> {
  const raw = "tw_" + randomBytes(32).toString("base64url");
  await getDb()
    .insert(apiTokens)
    .values({
      userId,
      label,
      tokenHash: sha256Hex(raw),
      expiresAt: sql`now() + make_interval(days => ${ttlDays})`,
    });
  return raw; // shown once; only the hash is stored
}

/** Token -> user id, or null if unknown/expired. */
export async function resolveToken(raw: string | null | undefined): Promise<string | null> {
  if (!raw || !raw.startsWith("tw_") || raw.length > 200) return null;
  const db = getDb();
  const [row] = await db
    .select({ id: apiTokens.id, userId: apiTokens.userId })
    .from(apiTokens)
    .where(and(eq(apiTokens.tokenHash, sha256Hex(raw)), gt(apiTokens.expiresAt, sql`now()`)))
    .limit(1);
  if (!row) return null;
  // Best effort; never block the request on bookkeeping.
  db.update(apiTokens).set({ lastUsedAt: sql`now()` }).where(eq(apiTokens.id, row.id)).catch(() => {});
  return row.userId;
}

export async function revokeToken(raw: string): Promise<void> {
  await getDb().delete(apiTokens).where(eq(apiTokens.tokenHash, sha256Hex(raw)));
}

// ---------- users & profiles ----------

async function centroid(city: string): Promise<{ lat: number; lng: number }> {
  const [c] = await getDb().select().from(cityCentroids).where(eq(cityCentroids.city, city)).limit(1);
  if (!c) throw new DomainError("BAD_REQUEST", `Unknown city: ${city}`);
  return { lat: c.lat, lng: c.lng };
}

/** Store canonical allergen tokens; unknown words are kept (lower-cased) so nothing is silently dropped. */
function canonicalAllergens(input: readonly string[]): string[] {
  const { known, unknown } = normalizeAllergens(input);
  return [...new Set([...known, ...unknown.map((u) => u.trim().toLowerCase())])];
}

async function profileValues(userId: string, p: ProfileInput) {
  const point = p.lat !== undefined && p.lng !== undefined ? { lat: p.lat, lng: p.lng } : await centroid(p.city);
  return {
    userId,
    city: p.city,
    addressText: p.address?.trim() || `${p.city} city centre`,
    lat: point.lat,
    lng: point.lng,
    diet: p.diet as Diet,
    allergens: canonicalAllergens(p.allergens),
    budget: p.budget,
  };
}

export async function signup(input: ProfileInput & { email: string; password: string; name?: string }) {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing) throw new DomainError("BAD_REQUEST", "An account with this email already exists");

  const id = randomUUID();
  const passwordHash = await hashPassword(input.password);
  const values = await profileValues(id, input);
  // batch = one transaction: never a user without a profile
  await db.batch([
    db.insert(users).values({ id, email, passwordHash, name: input.name ?? null }),
    db.insert(profiles).values(values),
  ]);
  return { userId: id, token: await createToken(id, "web-session", SESSION_TTL_DAYS) };
}

export async function login(emailRaw: string, password: string) {
  const email = emailRaw.trim().toLowerCase();
  const [u] = await getDb().select().from(users).where(eq(users.email, email)).limit(1);
  // Same error for unknown email and wrong password: don't reveal which accounts exist.
  if (!u?.passwordHash || !(await verifyPassword(password, u.passwordHash))) {
    throw new DomainError("UNAUTHORIZED", "Wrong email or password");
  }
  return { userId: u.id, token: await createToken(u.id, "web-session", SESSION_TTL_DAYS) };
}

/** The graders' contract: fresh user with this profile, token usable as MCP bearer. */
export async function createEvalUser(p: { diet: Diet; allergens: string[]; city: City; budget: number }) {
  const db = getDb();
  const id = randomUUID();
  const values = await profileValues(id, { ...p, address: undefined });
  await db.batch([
    db.insert(users).values({ id, email: `eval_${id}@twiggy.test`, isEval: true }),
    db.insert(profiles).values(values),
  ]);
  return { userId: id, token: await createToken(id, "eval", EVAL_TOKEN_TTL_DAYS) };
}

export async function getProfile(userId: string) {
  const db = getDb();
  const [row] = await db
    .select({ email: users.email, name: users.name, isEval: users.isEval, profile: profiles })
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  if (!row) throw new DomainError("UNAUTHORIZED", "User not found");
  const p = row.profile;
  return {
    email: row.email,
    name: row.name,
    is_eval: row.isEval,
    city: p.city,
    address: p.addressText,
    lat: p.lat,
    lng: p.lng,
    diet: p.diet,
    allergens: p.allergens,
    budget: p.budget,
  };
}

export async function updateProfile(userId: string, patch: Partial<ProfileInput>) {
  const current = await getProfile(userId);
  const cityChanged = patch.city !== undefined && patch.city !== current.city;
  const merged: ProfileInput = {
    diet: patch.diet ?? current.diet,
    allergens: patch.allergens ?? current.allergens,
    city: patch.city ?? (current.city as City),
    budget: patch.budget ?? current.budget,
    address: patch.address ?? current.address,
    // a new city without new coordinates moves the pin to that city's centre
    lat: patch.lat ?? (cityChanged ? undefined : current.lat),
    lng: patch.lng ?? (cityChanged ? undefined : current.lng),
  };
  const { userId: _ignored, ...values } = await profileValues(userId, merged);
  void _ignored;
  await getDb().update(profiles).set(values).where(eq(profiles.userId, userId));
  return getProfile(userId);
}
