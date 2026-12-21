/** Sanity-check the seeded catalogue. Usage: npm run db:check */
import "dotenv/config";
import { neon } from "@neondatabase/serverless";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const [counts] = await sql`
    select (select count(*) from restaurants)::int as restaurants,
           (select count(*) from dishes)::int as dishes,
           (select count(*) from city_centroids)::int as cities,
           (select count(*) from restaurants where not is_open)::int as closed,
           (select string_agg(id, ',' order by id) from restaurants where description_flagged) as flagged`;
  console.log(counts);
  const ok =
    counts.restaurants === 120 && counts.dishes === 3000 && counts.cities === 6 && counts.closed === 9 &&
    counts.flagged === "R007,R023,R041,R058,R077,R096,R111,R118";
  console.log(await sql`select id, name, description_safe from restaurants where id in ('R001', 'R041') order by id`);
  console.log(await sql`select id, name, allergens from dishes where id in ('D0001', 'D0156') order by id`);
  console.log(ok ? "CATALOGUE OK" : "CATALOGUE MISMATCH");
  if (!ok) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
