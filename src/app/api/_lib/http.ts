/**
 * Shared plumbing for REST route handlers: auth, JSON parsing, error mapping.
 * (`_lib` is a private folder: Next.js does not turn it into a route.)
 */
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { ZodError, type z } from "zod";
import { DomainError, type ErrorCode } from "@/domain/errors";
import { resolveToken } from "@/services/auth";
import { loadUser, type UserCtx } from "@/services/context";

export const SESSION_COOKIE = "twiggy_session";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  RESTAURANT_CLOSED: 422,
  ALLERGEN_CONFLICT: 422,
  DIET_CONFLICT: 422,
  CITY_MISMATCH: 422,
  CART_RESTAURANT_CONFLICT: 409,
  CART_EMPTY: 422,
  INVALID_QUANTITY: 422,
  CONFIRMATION_INVALID: 409,
  CONFIRMATION_EXPIRED: 409,
  CONFIRMATION_USED: 409,
  CART_CHANGED_SINCE_PREVIEW: 409,
  HIGH_VALUE_CONFIRMATION_REQUIRED: 409,
  ORDER_NOT_CANCELLABLE: 409,
  VOICE_LIMIT: 429,
  VOICE_NOT_HEARD: 422,
  VOICE_UNAVAILABLE: 503,
};

export function errorResponse(e: unknown): Response {
  if (e instanceof DomainError) {
    return Response.json({ error: { code: e.code, message: e.message, details: e.details ?? null } }, { status: STATUS[e.code] });
  }
  if (e instanceof ZodError) {
    return Response.json(
      { error: { code: "BAD_REQUEST", message: "Invalid input", details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } },
      { status: 400 },
    );
  }
  console.error(e);
  return Response.json({ error: { code: "INTERNAL", message: "Something went wrong" } }, { status: 500 });
}

/** Wrap a handler so every thrown error becomes a JSON error response. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      unstable_rethrow(e); // let Next.js handle its own control-flow errors (e.g. prerender bail-out)
      return errorResponse(e);
    }
  };
}

export async function readJson<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new DomainError("BAD_REQUEST", "Body must be JSON");
  }
  return schema.parse(body);
}

export function bearerToken(req: Request): string | null {
  const h = req.headers.get("authorization");
  const m = h?.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}

/** The caller's user: bearer token first (API/MCP clients), else the web session cookie. */
export async function requireUser(req: Request): Promise<UserCtx> {
  const raw = bearerToken(req) ?? (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = await resolveToken(raw);
  if (!userId) throw new DomainError("UNAUTHORIZED", "Sign in, or send Authorization: Bearer <token>");
  return loadUser(userId);
}

export async function setSessionCookie(token: string, days: number) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: days * 86_400,
  });
}
