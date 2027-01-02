import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import * as schema from "../drizzle/schema";
import { resolveDatabaseUrl } from "./_core/env";

// Neon HTTP, node-postgres, and PGlite share the query API used by this app.
export type AppDatabase = ReturnType<typeof drizzlePg<typeof schema>>;

let pool: pg.Pool | null = null;
let pglite: PGlite | null = null;

export function isNeonDatabaseUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "neon.tech" || host.endsWith(".neon.tech");
  } catch {
    return /neon\.tech/i.test(url);
  }
}

export function createDatabase(url: string): AppDatabase {
  if (isNeonDatabaseUrl(url)) {
    return drizzleNeon(neon(url), { schema }) as unknown as AppDatabase;
  }

  pool = new pg.Pool({
    connectionString: url,
    max: process.env.VERCEL ? 1 : 10,
    idleTimeoutMillis: 240_000,
    ssl: shouldUseDatabaseSsl(url) ? { rejectUnauthorized: true } : undefined,
  });
  return drizzlePg(pool, { schema });
}

export async function createPgliteDatabase(): Promise<AppDatabase> {
  pglite = new PGlite();
  return drizzlePglite(pglite, { schema }) as unknown as AppDatabase;
}

export function shouldUseDatabaseSsl(uri: string): boolean {
  if (process.env.DATABASE_SSL === "false") return false;
  if (process.env.DATABASE_SSL === "true") return true;
  try {
    const parsed = new URL(uri);
    return parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1";
  } catch {
    return false;
  }
}

export function currentDatabaseUrl(): string {
  return resolveDatabaseUrl();
}
