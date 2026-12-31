import { publicProcedure, router } from "./trpc";
import { z } from "zod";
import { ENV } from "./env";

export const systemRouter = router({
  health: publicProcedure
    .input(
      z
        .object({
          timestamp: z.number().min(0, "timestamp cannot be negative"),
        })
        .optional()
    )
    .query(() => ({
      ok: true,
      llmConfigured: Boolean(ENV.llmApiKey),
      databaseConfigured: Boolean(ENV.databaseUrl),
    })),
});
