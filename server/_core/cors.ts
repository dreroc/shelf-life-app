import type { Request, Response, NextFunction } from "express";
import { ENV } from "./env";

const DEFAULT_ORIGINS = [
  "capacitor://localhost",
  "ionic://localhost",
  "https://localhost",
  "http://localhost",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
];

export function allowedCorsOrigins(): string[] {
  const extra = ENV.corsOrigins
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const origins = new Set([...DEFAULT_ORIGINS, ...extra]);
  if (ENV.appOrigin) origins.add(ENV.appOrigin);
  return Array.from(origins);
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  if (allowedCorsOrigins().includes(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return true;
    if (url.hostname.endsWith(".vercel.app")) return true;
  } catch {
    return false;
  }
  return false;
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : undefined;
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "content-type, authorization, x-device-id, trpc-accept, x-trpc-source"
    );
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  next();
}
