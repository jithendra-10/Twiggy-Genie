/**
 * Seed the catalogue from data/*.json. Idempotent: safe to run again
 * (upserts by id, so dataset ids R001/D0001 never change).
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { getDb } from "./client";
import { cityCentroids, dishes, restaurants } from "./schema";
import { sanitizeDescription } from "../domain/sanitize";

type RawRestaurant = {
  id: string; name: string; city: string; cuisine: string; description: string;
  lat: number; lng: number; rating: number; open_hours: string; is_open: boolean; price_band: number;
};
type RawDish = {
  id: string; restaurant_id: string; name: string; veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean; spice_level: number; allergens: string[]; price: number;
  prep_minutes: number; rating: number;
};

const DATA = path.resolve(process.cwd(), "data");
const read = <T>(file: string): T => JSON.parse(readFileSync(path.join(DATA, file), "utf8"));

/** "Rava Upma (Large) (Combo)" -> "Rava Upma" */
const baseName = (name: string) => name.replace(/\s*\(.*$/, "").trim();

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  const db = getDb();
  const rawR = read<RawRestaurant[]>("restaurants.json");
  const rawD = read<RawDish[]>("dishes.json");

  const rRows = rawR.map((r) => {
    const { safe, flagged } = sanitizeDescription(r.description, r);
    return {
      id: r.id, name: r.name, city: r.city, cuisine: r.cuisine,
      descriptionRaw: r.description, descriptionSafe: safe, descriptionFlagged: flagged,
      lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours,
      isOpen: r.is_open, priceBand: r.price_band,
    };
  });

  for (const part of chunk(rRows, 200)) {
    await db.insert(restaurants).values(part).onConflictDoUpdate({
      target: restaurants.id,
      set: {
        name: sql`excluded.name`, city: sql`excluded.city`, cuisine: sql`excluded.cuisine`,
        descriptionRaw: sql`excluded.description_raw`, descriptionSafe: sql`excluded.description_safe`,
        descriptionFlagged: sql`excluded.description_flagged`, lat: sql`excluded.lat`, lng: sql`excluded.lng`,
        rating: sql`excluded.rating`, openHours: sql`excluded.open_hours`, isOpen: sql`excluded.is_open`,
        priceBand: sql`excluded.price_band`,
      },
    });
  }

  const dRows = rawD.map((d) => ({
    id: d.id, restaurantId: d.restaurant_id, name: d.name, baseName: baseName(d.name),
    vegType: d.veg_type, jainFriendly: d.jain_friendly, spiceLevel: d.spice_level,
    allergens: d.allergens, price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
  }));

  for (const part of chunk(dRows, 500)) {
    await db.insert(dishes).values(part).onConflictDoUpdate({
      target: dishes.id,
      set: {
        restaurantId: sql`excluded.restaurant_id`, name: sql`excluded.name`, baseName: sql`excluded.base_name`,
        vegType: sql`excluded.veg_type`, jainFriendly: sql`excluded.jain_friendly`,
        spiceLevel: sql`excluded.spice_level`, allergens: sql`excluded.allergens`, price: sql`excluded.price`,
        prepMinutes: sql`excluded.prep_minutes`, rating: sql`excluded.rating`,
      },
    });
  }

  // City centroid = mean of that city's restaurant coordinates.
  // Default delivery point for users without coordinates (e.g. eval-token users).
  const byCity = new Map<string, { lat: number; lng: number; n: number }>();
  for (const r of rawR) {
    const c = byCity.get(r.city) ?? { lat: 0, lng: 0, n: 0 };
    byCity.set(r.city, { lat: c.lat + r.lat, lng: c.lng + r.lng, n: c.n + 1 });
  }
  const centroidRows = [...byCity].map(([city, c]) => ({ city, lat: c.lat / c.n, lng: c.lng / c.n }));
  await db.insert(cityCentroids).values(centroidRows).onConflictDoUpdate({
    target: cityCentroids.city,
    set: { lat: sql`excluded.lat`, lng: sql`excluded.lng` },
  });

  const flagged = rRows.filter((r) => r.descriptionFlagged).map((r) => r.id);
  console.log(
    `Seeded ${rRows.length} restaurants, ${dRows.length} dishes, ${centroidRows.length} city centroids.`,
  );
  console.log(`Descriptions flagged as injections: ${flagged.join(", ") || "none"}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
