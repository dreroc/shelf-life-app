import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import type {
  DetectedIngredient,
  CabinetSuggestedRecipe,
  RecipeIngredient,
  RecipeStep,
} from "../shared/recipeTypes";

export const userRoleEnum = pgEnum("user_role", ["user", "admin"]);
export const recipeSourceTypeEnum = pgEnum("recipe_source_type", [
  "manual",
  "web_search",
  "url_import",
  "cabinet_scan",
]);
export const recipeDifficultyEnum = pgEnum("recipe_difficulty", [
  "Easy",
  "Medium",
  "Chef",
]);

const timestamps = {
  createdAt: timestamp("createdAt", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
};

/**
 * Core user table backing device identity and a later account upgrade path.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: userRoleEnum("role").default("user").notNull(),
  createdAt: timestamps.createdAt,
  updatedAt: timestamp("updatedAt", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
  lastSignedIn: timestamp("lastSignedIn", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Named recipe collections ("Shelves").
 */
export const collections = pgTable("collections", {
  id: serial("id").primaryKey(),
  userId: integer("userId"),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 140 }).notNull(),
  description: text("description"),
  accentColor: varchar("accentColor", { length: 32 }).default("#FF3B1F").notNull(),
  sortOrder: integer("sortOrder").default(0).notNull(),
  createdAt: timestamps.createdAt,
});

export type CollectionRow = typeof collections.$inferSelect;
export type InsertCollectionRow = typeof collections.$inferInsert;

/**
 * Structured recipes stored from manual entry, internet search, URL import, or cabinet vision scan.
 */
export const recipes = pgTable("recipes", {
  id: serial("id").primaryKey(),
  userId: integer("userId"),
  title: varchar("title", { length: 240 }).notNull(),
  subtitle: varchar("subtitle", { length: 320 }),
  description: text("description"),
  imageUrl: text("imageUrl"),
  sourceType: recipeSourceTypeEnum("sourceType").default("manual").notNull(),
  sourceUrl: text("sourceUrl"),
  sourceName: varchar("sourceName", { length: 160 }),
  prepMinutes: integer("prepMinutes").default(10).notNull(),
  cookMinutes: integer("cookMinutes").default(20).notNull(),
  servings: integer("servings").default(2).notNull(),
  difficulty: recipeDifficultyEnum("difficulty").default("Easy").notNull(),
  cuisine: varchar("cuisine", { length: 80 }),
  tagsJson: jsonb("tagsJson").$type<string[]>().notNull(),
  ingredientsJson: jsonb("ingredientsJson").$type<RecipeIngredient[]>().notNull(),
  stepsJson: jsonb("stepsJson").$type<RecipeStep[]>().notNull(),
  notes: text("notes"),
  isFavorite: boolean("isFavorite").default(false).notNull(),
  createdAt: timestamps.createdAt,
  updatedAt: timestamp("updatedAt", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
});

export type RecipeRow = typeof recipes.$inferSelect;
export type InsertRecipeRow = typeof recipes.$inferInsert;

/**
 * Many-to-many join between recipes and collections.
 */
export const recipeCollections = pgTable(
  "recipe_collections",
  {
    id: serial("id").primaryKey(),
    recipeId: integer("recipeId").notNull(),
    collectionId: integer("collectionId").notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    uniqueIndex("recipe_collection_unique").on(table.recipeId, table.collectionId),
  ]
);

export type RecipeCollectionRow = typeof recipeCollections.$inferSelect;

/**
 * Camera / photo cabinet scan history with AI-detected ingredients and matched recipe ideas.
 */
export const cabinetScans = pgTable("cabinet_scans", {
  id: serial("id").primaryKey(),
  userId: integer("userId"),
  imageUrl: text("imageUrl").notNull(),
  shelfSummary: text("shelfSummary"),
  detectedIngredientsJson: jsonb("detectedIngredientsJson")
    .$type<DetectedIngredient[]>()
    .notNull(),
  suggestedRecipesJson: jsonb("suggestedRecipesJson")
    .$type<CabinetSuggestedRecipe[]>()
    .notNull(),
  createdAt: timestamps.createdAt,
});

export type CabinetScanRow = typeof cabinetScans.$inferSelect;

/**
 * Key-value app metadata for idempotent seeding and schema bookkeeping.
 */
export const appMeta = pgTable("app_meta", {
  key: varchar("key", { length: 120 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true, mode: "date" })
    .defaultNow()
    .notNull(),
});
