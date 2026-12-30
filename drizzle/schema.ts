import {
  boolean,
  int,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  teamRole: varchar("teamRole", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Named recipe collections ("Shelves").
 */
export const collections = mysqlTable("collections", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 140 }).notNull(),
  description: text("description"),
  accentColor: varchar("accentColor", { length: 32 }).default("#FF3B1F").notNull(),
  sortOrder: int("sortOrder").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type CollectionRow = typeof collections.$inferSelect;
export type InsertCollectionRow = typeof collections.$inferInsert;

/**
 * Structured recipes stored from manual entry, internet search, URL import, or cabinet vision scan.
 */
export const recipes = mysqlTable("recipes", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  title: varchar("title", { length: 240 }).notNull(),
  subtitle: varchar("subtitle", { length: 320 }),
  description: text("description"),
  imageUrl: mediumtext("imageUrl"),
  sourceType: mysqlEnum("sourceType", [
    "manual",
    "web_search",
    "url_import",
    "cabinet_scan",
  ])
    .default("manual")
    .notNull(),
  sourceUrl: text("sourceUrl"),
  sourceName: varchar("sourceName", { length: 160 }),
  prepMinutes: int("prepMinutes").default(10).notNull(),
  cookMinutes: int("cookMinutes").default(20).notNull(),
  servings: int("servings").default(2).notNull(),
  difficulty: mysqlEnum("difficulty", ["Easy", "Medium", "Chef"])
    .default("Easy")
    .notNull(),
  cuisine: varchar("cuisine", { length: 80 }),
  tagsJson: text("tagsJson").notNull(),
  ingredientsJson: text("ingredientsJson").notNull(),
  stepsJson: text("stepsJson").notNull(),
  notes: text("notes"),
  isFavorite: boolean("isFavorite").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type RecipeRow = typeof recipes.$inferSelect;
export type InsertRecipeRow = typeof recipes.$inferInsert;

/**
 * Many-to-many join between recipes and collections.
 */
export const recipeCollections = mysqlTable(
  "recipe_collections",
  {
    id: int("id").autoincrement().primaryKey(),
    recipeId: int("recipeId").notNull(),
    collectionId: int("collectionId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("recipe_collection_unique").on(table.recipeId, table.collectionId),
  ]
);

export type RecipeCollectionRow = typeof recipeCollections.$inferSelect;

/**
 * Camera / photo cabinet scan history with AI-detected ingredients and matched recipe ideas.
 */
export const cabinetScans = mysqlTable("cabinet_scans", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  imageUrl: mediumtext("imageUrl").notNull(),
  shelfSummary: text("shelfSummary"),
  detectedIngredientsJson: text("detectedIngredientsJson").notNull(),
  suggestedRecipesJson: text("suggestedRecipesJson").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type CabinetScanRow = typeof cabinetScans.$inferSelect;

/**
 * Key-value app metadata for idempotent seeding and schema bookkeeping.
 */
export const appMeta = mysqlTable("app_meta", {
  key: varchar("key", { length: 120 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
