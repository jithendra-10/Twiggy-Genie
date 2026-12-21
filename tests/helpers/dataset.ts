import { readFileSync } from "node:fs";
import path from "node:path";
import type { DishFacts } from "@/domain/types";

const DATA = path.resolve(__dirname, "../../data");

export type RawRestaurant = {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
};

export type RawDish = {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
};

export function loadRawRestaurants(): RawRestaurant[] {
  return JSON.parse(readFileSync(path.join(DATA, "restaurants.json"), "utf8"));
}

export function loadRawDishes(): RawDish[] {
  return JSON.parse(readFileSync(path.join(DATA, "dishes.json"), "utf8"));
}

export function loadDishes(): (DishFacts & { restaurantId: string })[] {
  return loadRawDishes().map((d) => ({
    id: d.id,
    restaurantId: d.restaurant_id,
    name: d.name,
    vegType: d.veg_type,
    jainFriendly: d.jain_friendly,
    allergens: d.allergens,
    price: d.price,
    prepMinutes: d.prep_minutes,
    spiceLevel: d.spice_level,
  }));
}
