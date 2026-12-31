import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  appMeta,
  cabinetScans,
  collections,
  InsertUser,
  recipeCollections,
  recipes,
  users,
} from "../drizzle/schema";
import {
  CabinetSuggestedRecipe,
  CollectionDTO,
  DetectedIngredient,
  RecipeDifficulty,
  RecipeDTO,
  RecipeIngredient,
  RecipeSourceType,
  RecipeStep,
  slugifyCollectionName,
} from "../shared/recipeTypes";
// The managed database closes a connection after about 340 seconds without
// traffic, and TCP keep-alive does not prevent it. Keep this pool when changing
// the file: it closes idle connections first, so a request after a quiet period
// does not pick up a connection the server already dropped.
const IDLE_TIMEOUT_MS = 240_000;
const CONNECTION_LOST_CODES = new Set([
  "PROTOCOL_CONNECTION_LOST",
  "ECONNRESET",
  "EPIPE",
]);

function isConnectionLost(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}

function isReadStatement(query: unknown): boolean {
  const sql =
    typeof query === "string"
      ? query
      : (query as { sql?: unknown } | null)?.sql;
  return typeof sql === "string" && /^\s*(select|show)\b/i.test(sql);
}

function shouldUseDatabaseSsl(uri: string): boolean {
  if (process.env.DATABASE_SSL === "false") return false;
  if (process.env.DATABASE_SSL === "true") return true;
  try {
    const parsed = new URL(uri);
    return parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

function createDb(uri: string) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: process.env.VERCEL ? 2 : 10,
    maxIdle: process.env.VERCEL ? 1 : 5,
    idleTimeout: IDLE_TIMEOUT_MS,
    ssl: shouldUseDatabaseSsl(uri) ? { rejectUnauthorized: true } : undefined,
  });

  for (const method of ["query", "execute"] as const) {
    const run = pool[method].bind(pool) as (...args: unknown[]) => Promise<unknown>;
    const runWithRetry = async (...args: unknown[]) => {
      try {
        return await run(...args);
      } catch (error) {
        if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error;
        return run(...args);
      }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }

  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDb(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

function getAffectedRows(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  const affectedRows = (header as { affectedRows?: unknown } | null)?.affectedRows;
  return typeof affectedRows === "number" ? affectedRows : 0;
}

function getInsertId(result: unknown): number {
  const header = Array.isArray(result) ? result[0] : result;
  const id = (header as { insertId?: unknown } | null)?.insertId;
  return typeof id === "number" ? id : Number(id ?? 0);
}

function isDuplicateEntryError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; errno?: unknown; cause?: unknown };
    if (candidate.code === "ER_DUP_ENTRY" || candidate.errno === 1062) return true;
    current = candidate.cause;
  }
  return false;
}

function safeDbErrorCode(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const candidate = current as { code?: unknown; errno?: unknown; cause?: unknown };
    if (
      typeof candidate.code === "string" &&
      /^[A-Z0-9_]{1,40}$/.test(candidate.code)
    ) {
      return candidate.code;
    }
    if (typeof candidate.errno === "number" && Number.isInteger(candidate.errno)) {
      return `ERRNO_${candidate.errno}`;
    }
    current = candidate.cause;
  }
  return "UNKNOWN";
}

function buildUserWrite(user: InsertUser): {
  values: InsertUser;
  updateSet: Record<string, unknown>;
} {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const values: InsertUser = {
    openId: user.openId,
  };
  const updateSet: Record<string, unknown> = {};

  const textFields = ["name", "email", "loginMethod", "teamRole"] as const;
  type TextField = (typeof textFields)[number];

  const assignNullable = (field: TextField) => {
    const value = user[field];
    if (value === undefined) return;
    const normalized = value ?? null;
    values[field] = normalized;
    updateSet[field] = normalized;
  };

  textFields.forEach(assignNullable);

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  }

  if (!values.lastSignedIn) {
    values.lastSignedIn = new Date();
  }

  if (Object.keys(updateSet).length === 0) {
    updateSet.lastSignedIn = new Date();
  }

  return { values, updateSet };
}

export async function upsertUser(user: InsertUser): Promise<void> {
  const { values, updateSet } = buildUserWrite(user);
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  try {
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error(`[Database] Failed to upsert user (${safeDbErrorCode(error)})`);
    throw error;
  }
}

export async function createUserIfAbsent(
  user: InsertUser
): Promise<{ inserted: boolean }> {
  const { values } = buildUserWrite(user);
  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }
  try {
    await db.insert(users).values(values);
    return { inserted: true };
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      return { inserted: false };
    }
    console.error(`[Database] Failed to create user (${safeDbErrorCode(error)})`);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function updateUserTeamRole(
  openId: string,
  expectedRole: string | null,
  teamRole: string | null,
  lastSignedIn: Date
): Promise<{ updated: boolean }> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db
    .update(users)
    .set({ teamRole, lastSignedIn })
    .where(
      and(
        eq(users.openId, openId),
        expectedRole === null
          ? isNull(users.teamRole)
          : eq(users.teamRole, expectedRole)
      )
    );
  return { updated: getAffectedRows(result) === 1 };
}

// ---------------------------------------------------------------------------
// SHELF LIFE Domain Helpers & Idempotent Seeding
// ---------------------------------------------------------------------------

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function scopeWhere(
  userIdColumn: typeof collections.userId | typeof recipes.userId | typeof cabinetScans.userId,
  userId: number
) {
  return eq(userIdColumn, userId);
}

const SEED_VERSION = "v1";
const seedPromises = new Map<number, Promise<void>>();

function seedKeyForUser(userId: number): string {
  return `shelflife_seed_user_${userId}`;
}

/**
 * Idempotently seed starter shelves and 3 editorial recipes for one device/user.
 * Each visitor gets a private copy so anonymous traffic never shares rows.
 */
export async function ensureUserSeedData(userId: number): Promise<void> {
  const inflight = seedPromises.get(userId);
  if (inflight) return inflight;

  const seedPromise = (async () => {
    const db = await getDb();
    if (!db) return;

    const seedKey = seedKeyForUser(userId);
    const existing = await db
      .select()
      .from(appMeta)
      .where(eq(appMeta.key, seedKey))
      .limit(1);
    if (existing.length > 0 && existing[0].value === SEED_VERSION) {
      return;
    }

    // Seed starter collections
    const shelfDefs = [
      {
        name: "15-Min Heat",
        slug: "15-min-heat",
        description: "High-voltage weeknight bowls built straight from the pantry.",
        accentColor: "#FF3B1F",
        sortOrder: 0,
      },
      {
        name: "Pantry Staples",
        slug: "pantry-staples",
        description: "Cans, jars, and dry goods elevated into dinner.",
        accentColor: "#0D0D0D",
        sortOrder: 1,
      },
      {
        name: "Sunday Stove",
        slug: "sunday-stove",
        description: "Slow-simmered, deeply caramelized crowd pleasers.",
        accentColor: "#C85A17",
        sortOrder: 2,
      },
      {
        name: "Scanned Picks",
        slug: "scanned-picks",
        description: "Saved discoveries from live cabinet scans.",
        accentColor: "#2F6B3C",
        sortOrder: 3,
      },
    ];

    const shelfIds: Record<string, number> = {};
    for (const shelf of shelfDefs) {
      const res = await db.insert(collections).values({
        userId,
        ...shelf,
      });
      shelfIds[shelf.slug] = getInsertId(res);
    }

    const starterRecipes = [
      {
        title: "Chili Crisp Sesame Noodles",
        subtitle: "Slick, smoky, ten-minute shelf rescue",
        description:
          "Glossy wheat noodles whisked into an instant emulsion of crunchy chili crisp, toasted tahini, dark soy, and hot pasta water.",
        imageUrl: "/images/dish-chili-crisp-noodles.jpg",
        sourceType: "manual" as RecipeSourceType,
        sourceName: "SHELF LIFE House Edition",
        prepMinutes: 5,
        cookMinutes: 10,
        servings: 2,
        difficulty: "Easy" as RecipeDifficulty,
        cuisine: "Modern Asian",
        tags: ["15-Min", "Pantry", "Spicy", "Vegan"],
        ingredients: [
          { id: "ing1", amount: "8", unit: "oz", item: "dried wheat noodles or spaghetti", note: "" },
          { id: "ing2", amount: "3", unit: "tbsp", item: "chili crisp oil", note: "plus extra crunch to finish" },
          { id: "ing3", amount: "2", unit: "tbsp", item: "tahini or sesame paste", note: "stirred well" },
          { id: "ing4", amount: "2", unit: "tbsp", item: "soy sauce", note: "" },
          { id: "ing5", amount: "2", unit: "cloves", item: "garlic", note: "finely grated" },
          { id: "ing6", amount: "1", unit: "tbsp", item: "rice vinegar or fresh lemon juice", note: "" },
          { id: "ing7", amount: "2", unit: "stalks", item: "scallions", note: "thinly sliced on bias" },
          { id: "ing8", amount: "1", unit: "tbsp", item: "toasted sesame seeds", note: "" },
        ],
        steps: [
          {
            id: "st1",
            stepNumber: 1,
            title: "Build the bowl emulsion",
            instruction:
              "Whisk tahini, chili crisp oil, soy sauce, grated garlic, and acid directly in a large warm serving bowl until thick and glossy.",
            timerMinutes: 2,
          },
          {
            id: "st2",
            stepNumber: 2,
            title: "Boil & reserve starch",
            instruction:
              "Cook noodles in salted boiling water until bouncy and al dente. Scoop out ½ cup starchy cooking water before draining.",
            timerMinutes: 8,
          },
          {
            id: "st3",
            stepNumber: 3,
            title: "Toss hard to glaze",
            instruction:
              "Loosen the sauce with 3–4 tablespoons hot noodle water until silky, drop in the hot noodles, and toss vigorously. Crown with scallions, sesame seeds, and extra chili crisp.",
          },
        ],
        notes: "Add a crisp fried egg on top if you want extra richness.",
        isFavorite: true,
        shelves: ["15-min-heat", "pantry-staples"],
      },
      {
        title: "Charred Chickpeas over Whipped Lemon Tahini",
        subtitle: "One can, one lemon, maximum crunch",
        description:
          "Blistered pantry chickpeas roasted until shattering crisp, piled over cloud-light lemon-garlic tahini with vermilion chili oil.",
        imageUrl: "/images/dish-charred-chickpeas.jpg",
        sourceType: "cabinet_scan" as RecipeSourceType,
        sourceName: "Cabinet Vision Match",
        prepMinutes: 8,
        cookMinutes: 16,
        servings: 2,
        difficulty: "Easy" as RecipeDifficulty,
        cuisine: "Levantine",
        tags: ["Chickpeas", "High-Protein", "Gluten-Free", "Pantry"],
        ingredients: [
          { id: "c1", amount: "1", unit: "can", item: "chickpeas (15 oz)", note: "drained and patted bone-dry" },
          { id: "c2", amount: "3", unit: "tbsp", item: "extra-virgin olive oil", note: "" },
          { id: "c3", amount: "1/2", unit: "cup", item: "tahini", note: "" },
          { id: "c4", amount: "1", unit: "", item: "fresh lemon", note: "zested and juiced" },
          { id: "c5", amount: "1", unit: "clove", item: "garlic", note: "smashed into paste" },
          { id: "c6", amount: "3", unit: "tbsp", item: "ice-cold water", note: "for whipping tahini pale" },
          { id: "c7", amount: "1", unit: "tbsp", item: "chili crisp or smoked paprika oil", note: "for finishing" },
          { id: "c8", amount: "1/4", unit: "cup", item: "flat-leaf parsley", note: "roughly torn" },
        ],
        steps: [
          {
            id: "cs1",
            stepNumber: 1,
            title: "Blister the chickpeas",
            instruction:
              "Heat olive oil in a cast-iron skillet over medium-high heat. Add thoroughly dried chickpeas with a generous pinch of flaky salt and sear undisturbed until blistered and golden.",
            timerMinutes: 12,
          },
          {
            id: "cs2",
            stepNumber: 2,
            title: "Whip the tahini cloud",
            instruction:
              "Whisk tahini, lemon juice, garlic, and salt—it will seize up first. Stream in ice-cold water one tablespoon at a time until pale, airy, and spoonable.",
            timerMinutes: 3,
          },
          {
            id: "cs3",
            stepNumber: 3,
            title: "Swoosh & finish",
            instruction:
              "Spread whipped tahini across a cold stoneware plate, pile the sizzling chickpeas in the center, and finish with lemon zest, chili oil droplets, and torn parsley.",
          },
        ],
        notes: "Patting the chickpeas bone-dry with a kitchen towel is the whole secret to crisp skin.",
        isFavorite: true,
        shelves: ["pantry-staples", "scanned-picks"],
      },
      {
        title: "Burnt San Marzano & Confit Garlic Rigatoni",
        subtitle: "Caramelized tin tomatoes, zero cream needed",
        description:
          "Whole San Marzano tomatoes cooked down hard in olive oil and sweet blistered garlic until jammy and deeply savory, clinging to ridged pasta.",
        imageUrl: "/images/dish-burnt-tomato-rigatoni.jpg",
        sourceType: "manual" as RecipeSourceType,
        sourceName: "SHELF LIFE House Edition",
        prepMinutes: 10,
        cookMinutes: 30,
        servings: 4,
        difficulty: "Medium" as RecipeDifficulty,
        cuisine: "Italian",
        tags: ["Pasta", "Comfort", "San Marzano", "Date Night"],
        ingredients: [
          { id: "r1", amount: "1", unit: "lb", item: "bronze-die rigatoni", note: "" },
          { id: "r2", amount: "1", unit: "can", item: "San Marzano whole peeled tomatoes (28 oz)", note: "crushed by hand" },
          { id: "r3", amount: "1/3", unit: "cup", item: "extra-virgin olive oil", note: "" },
          { id: "r4", amount: "6", unit: "cloves", item: "garlic", note: "sliced paper-thin" },
          { id: "r5", amount: "1", unit: "tsp", item: "red pepper flakes", note: "" },
          { id: "r6", amount: "1", unit: "bunch", item: "fresh basil", note: "leaves torn, stems reserved" },
          { id: "r7", amount: "1", unit: "tsp", item: "flaky sea salt", note: "to taste" },
        ],
        steps: [
          {
            id: "rs1",
            stepNumber: 1,
            title: "Perfume the olive oil",
            instruction:
              "Warm olive oil over gentle medium-low heat with sliced garlic, basil stems, and red pepper flakes until the garlic turns pale gold and fragrant.",
            timerMinutes: 5,
          },
          {
            id: "rs2",
            stepNumber: 2,
            title: "Caramelize the tomatoes",
            instruction:
              "Pour in hand-crushed San Marzano tomatoes and turn heat up to medium-high. Let the sauce bubble hard and darken at the pan edges, scraping back in until thick and jammy.",
            timerMinutes: 20,
          },
          {
            id: "rs3",
            stepNumber: 3,
            title: "Emulsify with rigatoni",
            instruction:
              "Transfer al dente rigatoni straight into the skillet with ½ cup pasta water. Toss energetically for 90 seconds off the heat, remove basil stems, and finish with fresh torn basil and flaky salt.",
            timerMinutes: 2,
          },
        ],
        notes: "Use a wide 12-inch stainless or cast-iron pan so the tomato liquid evaporates fast instead of steaming.",
        isFavorite: false,
        shelves: ["sunday-stove", "pantry-staples"],
      },
    ];

    for (const item of starterRecipes) {
      const res = await db.insert(recipes).values({
        userId,
        title: item.title,
        subtitle: item.subtitle,
        description: item.description,
        imageUrl: item.imageUrl,
        sourceType: item.sourceType,
        sourceUrl: null,
        sourceName: item.sourceName,
        prepMinutes: item.prepMinutes,
        cookMinutes: item.cookMinutes,
        servings: item.servings,
        difficulty: item.difficulty,
        cuisine: item.cuisine,
        tagsJson: JSON.stringify(item.tags),
        ingredientsJson: JSON.stringify(item.ingredients),
        stepsJson: JSON.stringify(item.steps),
        notes: item.notes,
        isFavorite: item.isFavorite,
      });
      const recipeId = getInsertId(res);
      for (const slug of item.shelves) {
        const collectionId = shelfIds[slug];
        if (collectionId) {
          await db.insert(recipeCollections).values({ recipeId, collectionId });
        }
      }
    }

    await db
      .insert(appMeta)
      .values({ key: seedKey, value: SEED_VERSION })
      .onDuplicateKeyUpdate({ set: { value: SEED_VERSION } });
  })().catch((err) => {
    seedPromises.delete(userId);
    throw err;
  });

  seedPromises.set(userId, seedPromise);
  return seedPromise;
}

/** @deprecated Use ensureUserSeedData(userId). Kept so older call sites fail loudly if missed. */
export async function ensureSeedData(): Promise<void> {
  throw new Error("ensureSeedData() is no longer global; call ensureUserSeedData(userId)");
}

// ---------------------------------------------------------------------------
// Collections Queries
// ---------------------------------------------------------------------------

export async function listCollections(userId: number): Promise<CollectionDTO[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await ensureUserSeedData(userId);

  const rows = await db
    .select()
    .from(collections)
    .where(scopeWhere(collections.userId, userId))
    .orderBy(asc(collections.sortOrder), asc(collections.createdAt));

  if (rows.length === 0) return [];

  const links = await db
    .select()
    .from(recipeCollections)
    .where(
      inArray(
        recipeCollections.collectionId,
        rows.map((r) => r.id)
      )
    );

  const countMap = new Map<number, number>();
  for (const link of links) {
    countMap.set(link.collectionId, (countMap.get(link.collectionId) ?? 0) + 1);
  }

  return rows.map((row) => ({
    id: row.id,
    userId: row.userId ?? null,
    name: row.name,
    slug: row.slug,
    description: row.description ?? null,
    accentColor: row.accentColor,
    sortOrder: row.sortOrder,
    recipeCount: countMap.get(row.id) ?? 0,
    createdAt: row.createdAt,
  }));
}

export async function createCollection(params: {
  userId: number;
  name: string;
  description?: string;
  accentColor?: string;
}): Promise<CollectionDTO> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const slug = slugifyCollectionName(params.name);
  const res = await db.insert(collections).values({
    userId: params.userId,
    name: params.name.trim(),
    slug,
    description: params.description?.trim() || null,
    accentColor: params.accentColor || "#FF3B1F",
    sortOrder: 99,
  });
  const id = getInsertId(res);
  const [created] = await db
    .select()
    .from(collections)
    .where(eq(collections.id, id))
    .limit(1);

  return {
    id: created.id,
    userId: created.userId ?? null,
    name: created.name,
    slug: created.slug,
    description: created.description ?? null,
    accentColor: created.accentColor,
    sortOrder: created.sortOrder,
    recipeCount: 0,
    createdAt: created.createdAt,
  };
}

export async function renameCollection(params: {
  id: number;
  userId: number;
  name: string;
  description?: string;
}): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(collections)
    .set({
      name: params.name.trim(),
      slug: slugifyCollectionName(params.name),
      ...(params.description !== undefined
        ? { description: params.description.trim() || null }
        : {}),
    })
    .where(and(eq(collections.id, params.id), scopeWhere(collections.userId, params.userId)));
}

export async function deleteCollection(id: number, userId: number): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const [existing] = await db
    .select()
    .from(collections)
    .where(and(eq(collections.id, id), scopeWhere(collections.userId, userId)))
    .limit(1);
  if (!existing) return;

  await db.delete(recipeCollections).where(eq(recipeCollections.collectionId, id));
  await db.delete(collections).where(eq(collections.id, id));
}

// ---------------------------------------------------------------------------
// Recipes Queries
// ---------------------------------------------------------------------------

function mapRecipeRow(
  row: typeof recipes.$inferSelect,
  collectionIds: number[]
): RecipeDTO {
  return {
    id: row.id,
    userId: row.userId ?? null,
    title: row.title,
    subtitle: row.subtitle ?? null,
    description: row.description ?? null,
    imageUrl: row.imageUrl ?? null,
    sourceType: row.sourceType,
    sourceUrl: row.sourceUrl ?? null,
    sourceName: row.sourceName ?? null,
    prepMinutes: row.prepMinutes,
    cookMinutes: row.cookMinutes,
    servings: row.servings,
    difficulty: row.difficulty,
    cuisine: row.cuisine ?? null,
    tags: safeJsonParse<string[]>(row.tagsJson, []),
    ingredients: safeJsonParse<RecipeIngredient[]>(row.ingredientsJson, []),
    steps: safeJsonParse<RecipeStep[]>(row.stepsJson, []),
    notes: row.notes ?? null,
    isFavorite: row.isFavorite,
    collectionIds,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listRecipes(params: {
  userId: number;
  search?: string;
  collectionId?: number;
  sourceType?: RecipeSourceType;
  favoritesOnly?: boolean;
  tag?: string;
}): Promise<RecipeDTO[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await ensureUserSeedData(params.userId);

  const conditions = [scopeWhere(recipes.userId, params.userId)];
  if (params.sourceType) {
    conditions.push(eq(recipes.sourceType, params.sourceType));
  }
  if (params.favoritesOnly) {
    conditions.push(eq(recipes.isFavorite, true));
  }

  const rows = await db
    .select()
    .from(recipes)
    .where(and(...conditions))
    .orderBy(desc(recipes.createdAt), desc(recipes.id));

  if (rows.length === 0) return [];

  const links = await db
    .select()
    .from(recipeCollections)
    .where(
      inArray(
        recipeCollections.recipeId,
        rows.map((r) => r.id)
      )
    );

  const linkMap = new Map<number, number[]>();
  for (const l of links) {
    const arr = linkMap.get(l.recipeId) ?? [];
    arr.push(l.collectionId);
    linkMap.set(l.recipeId, arr);
  }

  let mapped = rows.map((row) => mapRecipeRow(row, linkMap.get(row.id) ?? []));

  if (params.collectionId) {
    mapped = mapped.filter((r) => r.collectionIds.includes(params.collectionId!));
  }

  if (params.tag?.trim()) {
    const needle = params.tag.trim().toLowerCase();
    mapped = mapped.filter((r) =>
      r.tags.some((t) => t.toLowerCase() === needle)
    );
  }

  if (params.search?.trim()) {
    const q = params.search.trim().toLowerCase();
    mapped = mapped.filter((r) => {
      const hay = [
        r.title,
        r.subtitle ?? "",
        r.description ?? "",
        r.cuisine ?? "",
        ...r.tags,
        ...r.ingredients.map((i) => i.item),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }

  return mapped;
}

export async function getRecipeById(
  id: number,
  userId: number
): Promise<RecipeDTO | null> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await ensureUserSeedData(userId);

  const [row] = await db
    .select()
    .from(recipes)
    .where(and(eq(recipes.id, id), scopeWhere(recipes.userId, userId)))
    .limit(1);

  if (!row) return null;

  const links = await db
    .select()
    .from(recipeCollections)
    .where(eq(recipeCollections.recipeId, id));

  return mapRecipeRow(
    row,
    links.map((l) => l.collectionId)
  );
}

export interface UpsertRecipeInput {
  userId: number;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  sourceType?: RecipeSourceType;
  sourceUrl?: string | null;
  sourceName?: string | null;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  difficulty: RecipeDifficulty;
  cuisine?: string | null;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  notes?: string | null;
  isFavorite?: boolean;
  collectionIds?: number[];
}

export async function createRecipe(input: UpsertRecipeInput): Promise<RecipeDTO> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const res = await db.insert(recipes).values({
    userId: input.userId,
    title: input.title.trim(),
    subtitle: input.subtitle?.trim() || null,
    description: input.description?.trim() || null,
    imageUrl: input.imageUrl || null,
    sourceType: input.sourceType ?? "manual",
    sourceUrl: input.sourceUrl || null,
    sourceName: input.sourceName?.trim() || null,
    prepMinutes: Math.max(0, Math.round(input.prepMinutes)),
    cookMinutes: Math.max(0, Math.round(input.cookMinutes)),
    servings: Math.max(1, Math.round(input.servings)),
    difficulty: input.difficulty,
    cuisine: input.cuisine?.trim() || null,
    tagsJson: JSON.stringify(input.tags),
    ingredientsJson: JSON.stringify(input.ingredients),
    stepsJson: JSON.stringify(input.steps),
    notes: input.notes?.trim() || null,
    isFavorite: input.isFavorite ?? false,
  });

  const recipeId = getInsertId(res);
  const uniqueCollectionIds = Array.from(new Set(input.collectionIds ?? []));
  for (const collectionId of uniqueCollectionIds) {
    await db
      .insert(recipeCollections)
      .values({ recipeId, collectionId })
      .onDuplicateKeyUpdate({ set: { collectionId } });
  }

  const created = await getRecipeById(recipeId, input.userId);
  if (!created) throw new Error("Failed to load newly created recipe");
  return created;
}

export async function updateRecipe(
  id: number,
  input: UpsertRecipeInput
): Promise<RecipeDTO | null> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const existing = await getRecipeById(id, input.userId);
  if (!existing) return null;

  await db
    .update(recipes)
    .set({
      title: input.title.trim(),
      subtitle: input.subtitle?.trim() || null,
      description: input.description?.trim() || null,
      imageUrl: input.imageUrl ?? existing.imageUrl,
      prepMinutes: Math.max(0, Math.round(input.prepMinutes)),
      cookMinutes: Math.max(0, Math.round(input.cookMinutes)),
      servings: Math.max(1, Math.round(input.servings)),
      difficulty: input.difficulty,
      cuisine: input.cuisine?.trim() || null,
      tagsJson: JSON.stringify(input.tags),
      ingredientsJson: JSON.stringify(input.ingredients),
      stepsJson: JSON.stringify(input.steps),
      notes: input.notes?.trim() || null,
      ...(input.isFavorite !== undefined ? { isFavorite: input.isFavorite } : {}),
    })
    .where(eq(recipes.id, id));

  if (input.collectionIds) {
    await setRecipeCollections(id, input.collectionIds, input.userId);
  }

  return getRecipeById(id, input.userId);
}

export async function deleteRecipe(id: number, userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const existing = await getRecipeById(id, userId);
  if (!existing) return false;

  await db.delete(recipeCollections).where(eq(recipeCollections.recipeId, id));
  await db.delete(recipes).where(eq(recipes.id, id));
  return true;
}

export async function toggleRecipeFavorite(
  id: number,
  userId: number
): Promise<{ isFavorite: boolean } | null> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const existing = await getRecipeById(id, userId);
  if (!existing) return null;

  const next = !existing.isFavorite;
  await db.update(recipes).set({ isFavorite: next }).where(eq(recipes.id, id));
  return { isFavorite: next };
}

export async function setRecipeCollections(
  recipeId: number,
  collectionIds: number[],
  userId: number
): Promise<number[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const existing = await getRecipeById(recipeId, userId);
  if (!existing) throw new Error("Recipe not found");

  await db.delete(recipeCollections).where(eq(recipeCollections.recipeId, recipeId));
  const uniqueIds = Array.from(new Set(collectionIds));
  for (const collectionId of uniqueIds) {
    await db
      .insert(recipeCollections)
      .values({ recipeId, collectionId })
      .onDuplicateKeyUpdate({ set: { collectionId } });
  }
  return uniqueIds;
}

// ---------------------------------------------------------------------------
// Cabinet Vision Scan History
// ---------------------------------------------------------------------------

export interface CabinetScanDTO {
  id: number;
  imageUrl: string;
  shelfSummary: string | null;
  detectedIngredients: DetectedIngredient[];
  suggestedRecipes: CabinetSuggestedRecipe[];
  createdAt: Date;
}

export async function saveCabinetScan(params: {
  userId: number;
  imageUrl: string;
  shelfSummary: string;
  detectedIngredients: DetectedIngredient[];
  suggestedRecipes: CabinetSuggestedRecipe[];
}): Promise<CabinetScanDTO> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const res = await db.insert(cabinetScans).values({
    userId: params.userId,
    imageUrl: params.imageUrl,
    shelfSummary: params.shelfSummary,
    detectedIngredientsJson: JSON.stringify(params.detectedIngredients),
    suggestedRecipesJson: JSON.stringify(params.suggestedRecipes),
  });
  const id = getInsertId(res);
  const [row] = await db
    .select()
    .from(cabinetScans)
    .where(eq(cabinetScans.id, id))
    .limit(1);

  return {
    id: row.id,
    imageUrl: row.imageUrl,
    shelfSummary: row.shelfSummary ?? null,
    detectedIngredients: safeJsonParse<DetectedIngredient[]>(
      row.detectedIngredientsJson,
      []
    ),
    suggestedRecipes: safeJsonParse<CabinetSuggestedRecipe[]>(
      row.suggestedRecipesJson,
      []
    ),
    createdAt: row.createdAt,
  };
}

export async function listCabinetScans(
  userId: number,
  limit = 10
): Promise<CabinetScanDTO[]> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const rows = await db
    .select()
    .from(cabinetScans)
    .where(scopeWhere(cabinetScans.userId, userId))
    .orderBy(desc(cabinetScans.createdAt), desc(cabinetScans.id))
    .limit(limit);

  return rows.map((row) => ({
    id: row.id,
    imageUrl: row.imageUrl,
    shelfSummary: row.shelfSummary ?? null,
    detectedIngredients: safeJsonParse<DetectedIngredient[]>(
      row.detectedIngredientsJson,
      []
    ),
    suggestedRecipes: safeJsonParse<CabinetSuggestedRecipe[]>(
      row.suggestedRecipesJson,
      []
    ),
    createdAt: row.createdAt,
  }));
}
