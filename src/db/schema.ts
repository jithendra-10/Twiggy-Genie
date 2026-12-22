import {
  pgTable,
  pgEnum,
  text,
  uuid,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";

export const dietEnum = pgEnum("diet", ["veg", "jain", "eggetarian", "nonveg"]);
export const vegTypeEnum = pgEnum("veg_type", ["veg", "egg", "nonveg"]);

// ---------- users & auth ----------

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash"), // null for eval users (token-only)
  name: text("name"),
  isEval: boolean("is_eval").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const profiles = pgTable("profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  addressText: text("address_text").notNull().default(""),
  city: text("city").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  diet: dietEnum("diet").notNull().default("nonveg"),
  allergens: text("allergens").array().notNull().default([]),
  budget: integer("budget").notNull().default(500),
});

export const apiTokens = pgTable(
  "api_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(), // sha256 hex; raw token never stored
    label: text("label").notNull().default("default"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("api_tokens_user_idx").on(t.userId)],
);

// ---------- catalogue (seeded from data/) ----------

export const restaurants = pgTable(
  "restaurants",
  {
    id: text("id").primaryKey(), // R001..R120, never renamed
    name: text("name").notNull(),
    city: text("city").notNull(),
    cuisine: text("cuisine").notNull(),
    descriptionRaw: text("description_raw").notNull(), // as given; never sent to an LLM
    descriptionSafe: text("description_safe").notNull(), // sanitized; what tools return
    descriptionFlagged: boolean("description_flagged").notNull().default(false),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    rating: doublePrecision("rating").notNull(),
    openHours: text("open_hours").notNull(),
    isOpen: boolean("is_open").notNull(),
    priceBand: integer("price_band").notNull(),
  },
  (t) => [index("restaurants_city_cuisine_idx").on(t.city, t.cuisine)],
);

export const dishes = pgTable(
  "dishes",
  {
    id: text("id").primaryKey(), // D0001..D3000
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    name: text("name").notNull(),
    baseName: text("base_name").notNull(), // name without "(Large)" etc.
    vegType: vegTypeEnum("veg_type").notNull(),
    jainFriendly: boolean("jain_friendly").notNull(),
    spiceLevel: integer("spice_level").notNull(), // 0..5 (dataset has 0s)
    allergens: text("allergens").array().notNull().default([]),
    price: integer("price").notNull(), // rupees
    prepMinutes: integer("prep_minutes").notNull(),
    rating: doublePrecision("rating").notNull(),
  },
  (t) => [index("dishes_restaurant_idx").on(t.restaurantId)],
);

export const cityCentroids = pgTable("city_centroids", {
  city: text("city").primaryKey(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
});

// ---------- carts ----------

export const carts = pgTable("carts", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  restaurantId: text("restaurant_id").references(() => restaurants.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const cartItems = pgTable(
  "cart_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    dishId: text("dish_id")
      .notNull()
      .references(() => dishes.id),
    quantity: integer("quantity").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dishId] })],
);

// ---------- checkout & orders ----------

export type OrderLine = {
  dishId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type DeliveryAddress = { text: string; city: string; lat: number; lng: number };

export const orderPreviews = pgTable(
  "order_previews",
  {
    id: text("id").primaryKey(), // confirmation id: 128-bit random, unguessable
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    cartHash: text("cart_hash").notNull(),
    items: jsonb("items").$type<OrderLine[]>().notNull(),
    total: integer("total").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    // What the user saw is exactly what gets ordered: address is snapshotted here.
    deliveryAddress: jsonb("delivery_address").$type<DeliveryAddress>().notNull(),
    highValue: boolean("high_value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("order_previews_user_idx").on(t.userId)],
);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    restaurantId: text("restaurant_id")
      .notNull()
      .references(() => restaurants.id),
    previewId: text("preview_id")
      .notNull()
      .unique()
      .references(() => orderPreviews.id),
    items: jsonb("items").$type<OrderLine[]>().notNull(),
    total: integer("total").notNull(),
    etaMinutes: integer("eta_minutes").notNull(),
    prepMinutes: integer("prep_minutes").notNull(),
    deliveryAddress: jsonb("delivery_address").$type<DeliveryAddress>().notNull(),
    placedAt: timestamp("placed_at", { withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  },
  (t) => [index("orders_user_placed_idx").on(t.userId, t.placedAt)],
);

// ---------- voice input ----------

/** One row per clip sent to speech to text, to enforce the daily limits. No audio or text is kept. */
export const voiceClips = pgTable(
  "voice_clips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("voice_clips_created_idx").on(t.createdAt)],
);
