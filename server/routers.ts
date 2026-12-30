import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import {
  recipeDifficultySchema,
  recipeIngredientSchema,
  recipeSourceTypeSchema,
  recipeStepSchema,
} from "../shared/recipeTypes";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import * as db from "./db";
import {
  analyzeCabinetPhoto,
  suggestRecipesFromShelfIngredients,
} from "./services/cabinetVision";
import {
  importRecipeFromUrl,
  searchInternetRecipes,
} from "./services/recipeParser";
import { storagePutPublic } from "./storage";

const recipePayloadSchema = z.object({
  title: z.string().min(1, "Title is required").max(240),
  subtitle: z.string().max(320).optional().nullable(),
  description: z.string().max(2000).optional().nullable(),
  imageUrl: z.string().max(2000).optional().nullable(),
  sourceType: recipeSourceTypeSchema.optional().default("manual"),
  sourceUrl: z.string().max(2000).optional().nullable(),
  sourceName: z.string().max(160).optional().nullable(),
  prepMinutes: z.number().int().min(0).max(1440).default(10),
  cookMinutes: z.number().int().min(0).max(1440).default(20),
  servings: z.number().int().min(1).max(48).default(2),
  difficulty: recipeDifficultySchema.default("Easy"),
  cuisine: z.string().max(80).optional().nullable(),
  tags: z.array(z.string().min(1).max(40)).max(12).default([]),
  ingredients: z.array(recipeIngredientSchema).min(1, "Add at least one ingredient"),
  steps: z.array(recipeStepSchema).min(1, "Add at least one step"),
  notes: z.string().max(3000).optional().nullable(),
  isFavorite: z.boolean().optional().default(false),
  collectionIds: z.array(z.number().int().positive()).optional().default([]),
});

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  collections: router({
    list: publicProcedure.query(({ ctx }) => db.listCollections(ctx.user?.id)),

    create: publicProcedure
      .input(
        z.object({
          name: z.string().min(1, "Shelf name is required").max(120),
          description: z.string().max(400).optional(),
          accentColor: z
            .string()
            .regex(/^#[0-9a-fA-F]{6}$/)
            .optional(),
        })
      )
      .mutation(({ ctx, input }) =>
        db.createCollection({
          userId: ctx.user?.id,
          name: input.name,
          description: input.description,
          accentColor: input.accentColor,
        })
      ),

    rename: publicProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          name: z.string().min(1).max(120),
          description: z.string().max(400).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await db.renameCollection({
          id: input.id,
          userId: ctx.user?.id,
          name: input.name,
          description: input.description,
        });
        return { ok: true } as const;
      }),

    delete: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        await db.deleteCollection(input.id, ctx.user?.id);
        return { ok: true } as const;
      }),
  }),

  recipes: router({
    list: publicProcedure
      .input(
        z
          .object({
            search: z.string().optional(),
            collectionId: z.number().int().positive().optional(),
            sourceType: recipeSourceTypeSchema.optional(),
            favoritesOnly: z.boolean().optional(),
            tag: z.string().optional(),
          })
          .optional()
      )
      .query(({ ctx, input }) =>
        db.listRecipes({
          userId: ctx.user?.id,
          ...input,
        })
      ),

    getById: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .query(async ({ ctx, input }) => {
        const recipe = await db.getRecipeById(input.id, ctx.user?.id);
        if (!recipe) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Recipe not found",
          });
        }
        return recipe;
      }),

    create: publicProcedure
      .input(recipePayloadSchema)
      .mutation(({ ctx, input }) =>
        db.createRecipe({
          userId: ctx.user?.id,
          ...input,
        })
      ),

    update: publicProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          data: recipePayloadSchema,
        })
      )
      .mutation(async ({ ctx, input }) => {
        const updated = await db.updateRecipe(input.id, {
          userId: ctx.user?.id,
          ...input.data,
        });
        if (!updated) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Recipe not found",
          });
        }
        return updated;
      }),

    delete: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const removed = await db.deleteRecipe(input.id, ctx.user?.id);
        if (!removed) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Recipe not found",
          });
        }
        return { ok: true } as const;
      }),

    toggleFavorite: publicProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const res = await db.toggleRecipeFavorite(input.id, ctx.user?.id);
        if (!res) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Recipe not found",
          });
        }
        return res;
      }),

    setCollections: publicProcedure
      .input(
        z.object({
          recipeId: z.number().int().positive(),
          collectionIds: z.array(z.number().int().positive()),
        })
      )
      .mutation(({ ctx, input }) =>
        db.setRecipeCollections(input.recipeId, input.collectionIds, ctx.user?.id)
      ),

    uploadPhoto: publicProcedure
      .input(
        z.object({
          imageDataUrl: z.string().min(30),
        })
      )
      .mutation(async ({ input }) => {
        const m = input.imageDataUrl.match(
          /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i
        );
        if (!m) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Please upload a JPEG, PNG, or WebP image.",
          });
        }
        const mimeType =
          m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
        const buffer = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
        if (buffer.byteLength > 10 * 1024 * 1024) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Image exceeds 10 MB limit.",
          });
        }
        const ext =
          mimeType === "image/png"
            ? "png"
            : mimeType === "image/webp"
              ? "webp"
              : "jpg";
        const uploaded = await storagePutPublic(
          `recipe-photos/dish.${ext}`,
          buffer,
          mimeType
        );
        return { url: uploaded.url };
      }),
  }),

  internet: router({
    search: publicProcedure
      .input(z.object({ query: z.string().min(2).max(400) }))
      .mutation(({ input }) => searchInternetRecipes(input.query)),

    importUrl: publicProcedure
      .input(z.object({ url: z.string().min(8).max(1000) }))
      .mutation(({ input }) => importRecipeFromUrl(input.url)),
  }),

  cabinet: router({
    scan: publicProcedure
      .input(
        z.object({
          imageDataUrl: z.string().optional(),
          useSampleCabinet: z.boolean().optional(),
          dietaryNote: z.string().max(240).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const result = await analyzeCabinetPhoto(input);
        const saved = await db.saveCabinetScan({
          userId: ctx.user?.id,
          imageUrl: result.imageUrl,
          shelfSummary: result.shelfSummary,
          detectedIngredients: result.detectedIngredients,
          suggestedRecipes: result.suggestedRecipes,
        });
        return saved;
      }),

    resuggest: publicProcedure
      .input(
        z.object({
          ingredients: z.array(z.string().min(1).max(100)).min(1).max(40),
          dietaryNote: z.string().max(240).optional(),
        })
      )
      .mutation(({ input }) =>
        suggestRecipesFromShelfIngredients(input.ingredients, input.dietaryNote)
      ),

    listScans: publicProcedure.query(({ ctx }) =>
      db.listCabinetScans(ctx.user?.id, 8)
    ),
  }),
});

export type AppRouter = typeof appRouter;
