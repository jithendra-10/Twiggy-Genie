/** One-click demo account: a fresh user with a preset profile, signed in with a session cookie. */
import { z } from "zod";
import { SESSION_TTL_DAYS, createEvalUser } from "@/services/auth";
import { handle, readJson, setSessionCookie } from "../../_lib/http";

const DEMO_PRESETS = {
  veg: { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
  jain: { diet: "jain", allergens: ["dairy"], city: "Mumbai", budget: 400 },
  nonveg: { diet: "nonveg", allergens: ["shellfish"], city: "Chennai", budget: 800 },
} as const;

const body = z.object({ preset: z.enum(["veg", "jain", "nonveg"]).default("veg") });

export const POST = handle(async (req: Request) => {
  const { preset } = await readJson(req, body);
  const p = DEMO_PRESETS[preset];
  const { token } = await createEvalUser({ ...p, allergens: [...p.allergens] });
  await setSessionCookie(token, SESSION_TTL_DAYS);
  return Response.json({ ok: true, preset });
});
