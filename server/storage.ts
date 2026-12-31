import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { ENV } from "./_core/env";

export type StoredObject = {
  key: string;
  url: string;
};

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

function normalizeKey(relKey: string): string {
  return relKey.replace(/^\/+/, "");
}

function toBuffer(data: Buffer | Uint8Array | string): Buffer {
  if (typeof data === "string") return Buffer.from(data);
  return Buffer.from(data);
}

function dataUrlFor(buffer: Buffer, contentType: string): string {
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

function localUploadRoot(): string {
  return path.resolve(process.cwd(), "uploads");
}

async function putLocal(
  key: string,
  buffer: Buffer
): Promise<StoredObject> {
  const dest = path.join(localUploadRoot(), key);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, buffer);
  return { key, url: `/uploads/${key}` };
}

async function putVercelBlob(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<StoredObject> {
  const { put } = await import("@vercel/blob");
  const blob = await put(key, buffer, {
    access: "public",
    contentType,
    token: ENV.blobReadWriteToken,
    addRandomSuffix: false,
  });
  return { key, url: blob.url };
}

async function putS3(
  key: string,
  buffer: Buffer,
  contentType: string
): Promise<StoredObject> {
  const client = new S3Client({ region: ENV.s3Region });
  await client.send(
    new PutObjectCommand({
      Bucket: ENV.s3Bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    })
  );
  const base =
    ENV.s3PublicBaseUrl ||
    `https://${ENV.s3Bucket}.s3.${ENV.s3Region}.amazonaws.com`;
  return { key, url: `${base}/${key}` };
}

/**
 * Persist a public image. Preference order:
 * 1. Vercel Blob when BLOB_READ_WRITE_TOKEN is set
 * 2. S3-compatible bucket when S3_BUCKET is set
 * 3. Local disk under /uploads when not running on Vercel
 * 4. Inline data URL stored in the database (Vercel without blob/S3)
 */
export async function storagePutPublic(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
): Promise<StoredObject> {
  const key = appendHashSuffix(normalizeKey(relKey));
  const buffer = toBuffer(data);

  if (ENV.blobReadWriteToken) {
    return putVercelBlob(key, buffer, contentType);
  }
  if (ENV.s3Bucket) {
    return putS3(key, buffer, contentType);
  }
  if (!ENV.isVercel) {
    return putLocal(key, buffer);
  }
  return { key, url: dataUrlFor(buffer, contentType) };
}

export function bufferToDataUrl(buffer: Buffer, mimeType: string): string {
  return dataUrlFor(buffer, mimeType);
}
