import type { Request } from "express";
import type { User } from "../drizzle/schema";
import * as db from "./db";

export const DEVICE_ID_HEADER = "x-device-id";
export const DEVICE_OPEN_ID_PREFIX = "device:";

const DEVICE_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidDeviceId(value: unknown): value is string {
  return typeof value === "string" && DEVICE_ID_PATTERN.test(value.trim());
}

export function readDeviceId(req: Request): string | null {
  const header = req.headers[DEVICE_ID_HEADER];
  const raw = Array.isArray(header) ? header[0] : header;
  if (!isValidDeviceId(raw)) return null;
  return raw.trim().toLowerCase();
}

export function deviceOpenId(deviceId: string): string {
  return `${DEVICE_OPEN_ID_PREFIX}${deviceId}`;
}

export async function resolveDeviceUser(req: Request): Promise<User | null> {
  const deviceId = readDeviceId(req);
  if (!deviceId) return null;

  const openId = deviceOpenId(deviceId);
  const existing = await db.getUserByOpenId(openId);
  if (existing) {
    await db.ensureUserSeedData(existing.id);
    return existing;
  }

  await db.createUserIfAbsent({
    openId,
    name: "This device",
    loginMethod: "device",
  });
  const created = await db.getUserByOpenId(openId);
  if (!created) return null;
  await db.ensureUserSeedData(created.id);
  return created;
}
