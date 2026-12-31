import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { DEVICE_ID_STORAGE_KEY } from "@shared/device";

function createDeviceId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === "x" ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

export async function getOrCreateDeviceId(): Promise<string> {
  if (Capacitor.isNativePlatform()) {
    const stored = await Preferences.get({ key: DEVICE_ID_STORAGE_KEY });
    if (stored.value) return stored.value;
    const created = createDeviceId();
    await Preferences.set({ key: DEVICE_ID_STORAGE_KEY, value: created });
    return created;
  }

  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing) return existing;
    const created = createDeviceId();
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return createDeviceId();
  }
}

export function apiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ?? "";
  if (!path.startsWith("/")) return `${base}/${path}`;
  return `${base}${path}`;
}
