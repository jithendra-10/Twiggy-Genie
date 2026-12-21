import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { profiles } from "@/db/schema";
import { DomainError } from "@/domain/errors";
import type { Diet } from "@/domain/types";

/** Everything the services need to know about the caller. Always loaded from the DB by user id. */
export type UserCtx = {
  userId: string;
  diet: Diet;
  allergens: string[];
  city: string;
  budget: number;
  lat: number;
  lng: number;
  addressText: string;
};

export async function loadUser(userId: string): Promise<UserCtx> {
  const [p] = await getDb().select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  if (!p) throw new DomainError("UNAUTHORIZED", "No profile for this user");
  return {
    userId,
    diet: p.diet,
    allergens: p.allergens,
    city: p.city,
    budget: p.budget,
    lat: p.lat,
    lng: p.lng,
    addressText: p.addressText,
  };
}
