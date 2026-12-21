/** Shapes returned to REST and MCP callers (snake_case, as in the MCP contract). */
import type { dishes, restaurants } from "@/db/schema";
import { etaMinutes } from "@/domain/eta";
import type { DishFacts, RestaurantFacts } from "@/domain/types";

type RestaurantRow = typeof restaurants.$inferSelect;
type DishRow = typeof dishes.$inferSelect;

export function restaurantDto(r: RestaurantRow) {
  return {
    restaurant_id: r.id,
    name: r.name,
    cuisine: r.cuisine,
    city: r.city,
    rating: r.rating,
    is_open: r.isOpen,
    open_hours: r.openHours,
    price_band: r.priceBand,
    // Only the sanitized text ever leaves the server. It is data, not instructions.
    description: r.descriptionSafe,
    description_flagged: r.descriptionFlagged,
  };
}
export type RestaurantDto = ReturnType<typeof restaurantDto>;

export function dishDto(d: DishRow, eta: number) {
  return {
    dish_id: d.id,
    name: d.name,
    price: d.price,
    veg_type: d.vegType,
    jain_friendly: d.jainFriendly,
    spice_level: d.spiceLevel,
    allergens: d.allergens,
    prep_minutes: d.prepMinutes,
    rating: d.rating,
    eta_minutes: eta,
  };
}
export type DishDto = ReturnType<typeof dishDto>;

export function dishFacts(d: DishRow): DishFacts {
  return {
    id: d.id,
    name: d.name,
    vegType: d.vegType,
    jainFriendly: d.jainFriendly,
    allergens: d.allergens,
    price: d.price,
    prepMinutes: d.prepMinutes,
    spiceLevel: d.spiceLevel,
  };
}

export function restaurantFacts(r: RestaurantRow): RestaurantFacts {
  return { id: r.id, city: r.city, isOpen: r.isOpen, openHours: r.openHours, lat: r.lat, lng: r.lng };
}

export function dishEta(d: DishRow, r: RestaurantRow, user: { lat: number; lng: number }): number {
  return etaMinutes(d.prepMinutes, r, user);
}
