import express, { type Express } from "express";
import fs from "node:fs";
import path from "node:path";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { corsMiddleware } from "./cors";
import { serveStatic } from "./vite";
import { resolveDatabaseUrl } from "./env";

export function jsonBodyLimit(): string {
  // Vercel Functions reject bodies over 4.5 MB. Keep a margin for headers.
  return process.env.VERCEL ? "4mb" : "8mb";
}

export function createApp(options?: { serveClient?: boolean }): Express {
  const app = express();
  app.set("trust proxy", 1);
  app.use(corsMiddleware);
  app.use(express.json({ limit: jsonBodyLimit() }));
  app.use(express.urlencoded({ limit: jsonBodyLimit(), extended: true }));

  app.get("/api/health", (_req, res) =>
    res.json({
      status: "ok",
      databaseConfigured: Boolean(resolveDatabaseUrl()),
      llmConfigured: Boolean(
        process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || process.env.XAI_API_KEY
      ),
    })
  );

  const uploadsDir = path.resolve(process.cwd(), "uploads");
  if (fs.existsSync(uploadsDir) || !process.env.VERCEL) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    app.use("/uploads", express.static(uploadsDir));
  }

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  if (options?.serveClient !== false && process.env.NODE_ENV !== "development") {
    serveStatic(app);
  }

  return app;
}
