import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { readDeviceId, resolveDeviceUser } from "../device";
import { resolveDatabaseUrl } from "./env";

export type AppUser = User;

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: AppUser | null;
  /** True when the request carried a valid x-device-id header. */
  deviceIdPresent: boolean;
  /** True when DATABASE_URL or POSTGRES_URL is set. */
  databaseConfigured: boolean;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: AppUser | null = null;

  try {
    user = await resolveDeviceUser(opts.req);
  } catch (error) {
    console.warn("[device] Failed to resolve device user:", error);
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
    deviceIdPresent: readDeviceId(opts.req) !== null,
    databaseConfigured: Boolean(resolveDatabaseUrl()),
  };
}
