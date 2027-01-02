function firstEnv(...keys: string[]): string {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return "";
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function defaultLlmBaseUrl(): string {
  if (firstEnv("XAI_API_KEY") && !firstEnv("LLM_API_KEY", "OPENAI_API_KEY")) {
    return "https://api.x.ai/v1";
  }
  return "https://api.openai.com/v1";
}

function usingXai(): boolean {
  const base = ENV.llmBaseUrl.toLowerCase();
  return base.includes("api.x.ai") || Boolean(firstEnv("XAI_API_KEY") && !firstEnv("OPENAI_API_KEY", "LLM_API_KEY"));
}

export function resolveDatabaseUrl(): string {
  return firstEnv("DATABASE_URL", "POSTGRES_URL");
}

export const ENV = {
  get databaseUrl() {
    return resolveDatabaseUrl();
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get isVercel() {
    return Boolean(process.env.VERCEL);
  },
  get llmApiKey() {
    return firstEnv("LLM_API_KEY", "OPENAI_API_KEY", "XAI_API_KEY");
  },
  get llmBaseUrl() {
    const explicit = process.env.LLM_BASE_URL?.trim();
    return stripTrailingSlash(explicit || defaultLlmBaseUrl());
  },
  get llmModel() {
    return (
      process.env.LLM_MODEL?.trim() ||
      (usingXai() ? "grok-4" : "gpt-4o-mini")
    );
  },
  get llmVisionModel() {
    return (
      process.env.LLM_VISION_MODEL?.trim() ||
      process.env.LLM_MODEL?.trim() ||
      (usingXai() ? "grok-4" : "gpt-4o")
    );
  },
  get blobReadWriteToken() {
    return process.env.BLOB_READ_WRITE_TOKEN ?? "";
  },
  get s3Bucket() {
    return process.env.S3_BUCKET ?? "";
  },
  get s3Region() {
    return process.env.S3_REGION || process.env.AWS_REGION || "us-east-1";
  },
  get s3PublicBaseUrl() {
    return stripTrailingSlash(process.env.S3_PUBLIC_BASE_URL ?? "");
  },
  get corsOrigins() {
    return process.env.CORS_ORIGINS ?? "";
  },
  get appOrigin() {
    return stripTrailingSlash(process.env.APP_ORIGIN ?? "");
  },
  /** Stay under Vercel's 4.5 MB request-body cap after base64 expansion. */
  get maxImageBytes() {
    return 3 * 1024 * 1024;
  },
};
