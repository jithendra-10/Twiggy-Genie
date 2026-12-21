export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof DIETS)[number];

export type VegType = "veg" | "egg" | "nonveg";

export const CITIES = ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"] as const;
export type City = (typeof CITIES)[number];

export const CUISINES = [
  "South Indian",
  "Chinese",
  "Street Food",
  "Healthy",
  "North Indian",
  "Seafood",
  "Biryani",
  "Desserts",
] as const;

/** The dish fields guardrails care about. */
export type DishFacts = {
  id: string;
  name: string;
  vegType: VegType;
  jainFriendly: boolean;
  allergens: string[];
  price: number;
  prepMinutes: number;
  spiceLevel: number;
};

export type RestaurantFacts = {
  id: string;
  city: string;
  isOpen: boolean;
  openHours: string;
  lat: number;
  lng: number;
};

export type UserConstraints = {
  diet: Diet;
  allergens: string[]; // canonical tokens
  city: string;
};
