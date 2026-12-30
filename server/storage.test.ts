import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { storagePutPublic } from "./storage";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("storagePutPublic", () => {
  it("stores files on local disk when no blob or S3 credentials are configured", async () => {
    const cwd = await mkdtemp(path.join(os.tmpdir(), "shelflife-uploads-"));
    const original = process.cwd();
    process.chdir(cwd);
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("S3_BUCKET", "");
    try {
      const stored = await storagePutPublic("recipe-photos/dish.jpg", Buffer.from("jpeg-bytes"), "image/jpeg");
      expect(stored.url).toMatch(/^\/uploads\/recipe-photos\/dish_[0-9a-f]{8}\.jpg$/);
      const written = await readFile(path.join(cwd, stored.url.replace(/^\//, "")));
      expect(written.toString()).toBe("jpeg-bytes");
    } finally {
      process.chdir(original);
    }
  });

  it("falls back to an inline data URL on Vercel when object storage is unset", async () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("S3_BUCKET", "");
    const stored = await storagePutPublic("cabinet-scans/shelf.jpg", Buffer.from("scan"), "image/jpeg");
    expect(stored.url.startsWith("data:image/jpeg;base64,")).toBe(true);
  });
});
