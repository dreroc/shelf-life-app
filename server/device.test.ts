import { describe, expect, it } from "vitest";
import { deviceOpenId, isValidDeviceId, readDeviceId } from "./device";
import { isAllowedOrigin } from "./_core/cors";
import { ENV } from "./_core/env";

describe("device identity", () => {
  it("accepts UUID device IDs and rejects missing or shared anonymous values", () => {
    expect(isValidDeviceId("2c1b0a9e-4d3f-4a21-9c8b-7e6d5c4b3a21")).toBe(true);
    expect(isValidDeviceId("not-a-device")).toBe(false);
    expect(isValidDeviceId("")).toBe(false);
    expect(isValidDeviceId(null)).toBe(false);
  });

  it("reads the device header case-insensitively", () => {
    const req = {
      headers: { "x-device-id": "2C1B0A9E-4D3F-4A21-9C8B-7E6D5C4B3A21" },
    } as never;
    expect(readDeviceId(req)).toBe("2c1b0a9e-4d3f-4a21-9c8b-7e6d5c4b3a21");
  });

  it("namespaces device users so they can later upgrade to accounts", () => {
    expect(deviceOpenId("2c1b0a9e-4d3f-4a21-9c8b-7e6d5c4b3a21")).toBe(
      "device:2c1b0a9e-4d3f-4a21-9c8b-7e6d5c4b3a21"
    );
  });
});

describe("CORS for hosted web and Capacitor shells", () => {
  it("allows Capacitor origins and configured app origins", () => {
    expect(isAllowedOrigin("capacitor://localhost")).toBe(true);
    expect(isAllowedOrigin("https://localhost")).toBe(true);
    expect(isAllowedOrigin("https://evil.example")).toBe(false);
  });
});

describe("independent runtime env", () => {
  it("does not require Manus variables to resolve LLM defaults", () => {
    expect(ENV.llmBaseUrl.startsWith("https://")).toBe(true);
    expect(ENV.maxImageBytes).toBe(3 * 1024 * 1024);
  });

  it("reads DATABASE_URL first and falls back to POSTGRES_URL", async () => {
    const { resolveDatabaseUrl } = await import("./_core/env");
    const previousDb = process.env.DATABASE_URL;
    const previousPg = process.env.POSTGRES_URL;
    try {
      process.env.DATABASE_URL = "postgresql://primary/db";
      process.env.POSTGRES_URL = "postgresql://fallback/db";
      expect(resolveDatabaseUrl()).toBe("postgresql://primary/db");
      delete process.env.DATABASE_URL;
      expect(resolveDatabaseUrl()).toBe("postgresql://fallback/db");
    } finally {
      if (previousDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDb;
      if (previousPg === undefined) delete process.env.POSTGRES_URL;
      else process.env.POSTGRES_URL = previousPg;
    }
  });
});
