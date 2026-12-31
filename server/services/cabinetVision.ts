import { readFile } from "node:fs/promises";
import path from "node:path";
import { nanoid } from "nanoid";
import {
  CabinetSuggestedRecipe,
  DetectedIngredient,
  RecipeDifficulty,
} from "../../shared/recipeTypes";
import { ENV } from "../_core/env";
import { invokeLLM } from "../_core/llm";
import { bufferToDataUrl, storagePutPublic } from "../storage";
import { extractJsonFromLlmText, resolveProjectModel } from "./recipeParser";

export interface CabinetScanOutput {
  imageUrl: string;
  shelfSummary: string;
  detectedIngredients: DetectedIngredient[];
  suggestedRecipes: CabinetSuggestedRecipe[];
}

const CABINET_SCAN_SCHEMA = {
  name: "cabinet_vision_analysis",
  strict: true,
  schema: {
    type: "object",
    properties: {
      shelfSummary: { type: "string" },
      detectedIngredients: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: { type: "string" },
            category: { type: "string" },
            quantityHint: { type: "string" },
            confidence: { type: "string", enum: ["high", "medium", "low"] },
          },
          required: ["name", "category", "quantityHint", "confidence"],
          additionalProperties: false,
        },
      },
      suggestedRecipes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: { type: "string" },
            subtitle: { type: "string" },
            description: { type: "string" },
            prepMinutes: { type: "integer" },
            cookMinutes: { type: "integer" },
            servings: { type: "integer" },
            difficulty: { type: "string", enum: ["Easy", "Medium", "Chef"] },
            cuisine: { type: "string" },
            tags: { type: "array", items: { type: "string" } },
            matchPercent: { type: "integer" },
            haveIngredients: { type: "array", items: { type: "string" } },
            missingIngredients: { type: "array", items: { type: "string" } },
            chefNote: { type: "string" },
            ingredients: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  amount: { type: "string" },
                  unit: { type: "string" },
                  item: { type: "string" },
                  note: { type: "string" },
                },
                required: ["amount", "unit", "item", "note"],
                additionalProperties: false,
              },
            },
            steps: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  instruction: { type: "string" },
                  timerMinutes: { type: "integer" },
                },
                required: ["title", "instruction", "timerMinutes"],
                additionalProperties: false,
              },
            },
          },
          required: [
            "title",
            "subtitle",
            "description",
            "prepMinutes",
            "cookMinutes",
            "servings",
            "difficulty",
            "cuisine",
            "tags",
            "matchPercent",
            "haveIngredients",
            "missingIngredients",
            "chefNote",
            "ingredients",
            "steps",
          ],
          additionalProperties: false,
        },
      },
    },
    required: ["shelfSummary", "detectedIngredients", "suggestedRecipes"],
    additionalProperties: false,
  },
};

function parseDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } {
  const m = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!m) {
    throw new Error("Unsupported image format. Please capture or upload a JPEG, PNG, or WebP photo.");
  }
  const mimeType = m[1].toLowerCase() === "image/jpg" ? "image/jpeg" : m[1].toLowerCase();
  const buffer = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  if (buffer.byteLength > ENV.maxImageBytes) {
    throw new Error("Photo is too large (max 3 MB). Compress the image and try again.");
  }
  return { mimeType, buffer };
}

function normalizeSuggestedRecipes(raw: unknown[]): CabinetSuggestedRecipe[] {
  return raw
    .map((item) => {
      const r = item as {
        title: string;
        subtitle?: string;
        description?: string;
        prepMinutes?: number;
        cookMinutes?: number;
        servings?: number;
        difficulty?: RecipeDifficulty;
        cuisine?: string;
        tags?: string[];
        matchPercent?: number;
        haveIngredients?: string[];
        missingIngredients?: string[];
        chefNote?: string;
        ingredients?: Array<{ amount?: string; unit?: string; item: string; note?: string }>;
        steps?: Array<{ title?: string; instruction: string; timerMinutes?: number }>;
      };

      const have = (r.haveIngredients || []).filter(Boolean);
      const missing = (r.missingIngredients || []).filter(Boolean);
      const computedMatch =
        typeof r.matchPercent === "number" && r.matchPercent >= 0 && r.matchPercent <= 100
          ? Math.round(r.matchPercent)
          : have.length + missing.length > 0
            ? Math.round((have.length / (have.length + missing.length)) * 100)
            : 80;

      return {
        id: nanoid(10),
        title: r.title || "Shelf Special",
        subtitle: r.subtitle || "Matched to your cabinet",
        description: r.description || "",
        prepMinutes: Math.max(0, r.prepMinutes ?? 10),
        cookMinutes: Math.max(0, r.cookMinutes ?? 20),
        servings: Math.max(1, r.servings ?? 2),
        difficulty: r.difficulty || "Easy",
        cuisine: r.cuisine || "Modern Pantry",
        tags: (r.tags || []).slice(0, 6),
        matchPercent: computedMatch,
        haveIngredients: have,
        missingIngredients: missing,
        chefNote: r.chefNote || "",
        ingredients: (r.ingredients || []).map((ing) => ({
          id: nanoid(8),
          amount: ing.amount || "",
          unit: ing.unit || "",
          item: ing.item,
          note: ing.note || "",
        })),
        steps: (r.steps || []).map((s, idx) => ({
          id: nanoid(8),
          stepNumber: idx + 1,
          title: s.title || "",
          instruction: s.instruction,
          timerMinutes: s.timerMinutes && s.timerMinutes > 0 ? s.timerMinutes : undefined,
        })),
      };
    })
    .sort((a, b) => b.matchPercent - a.matchPercent);
}

/**
 * Upload a cabinet/pantry image to Manus storage, obtain an externally fetchable signed URL,
 * and run Vision LLM analysis to detect shelf ingredients + suggest matched recipes.
 */
export async function analyzeCabinetPhoto(params: {
  imageDataUrl?: string;
  useSampleCabinet?: boolean;
  dietaryNote?: string;
}): Promise<CabinetScanOutput> {
  let buffer: Buffer;
  let mimeType = "image/jpeg";
  let publicDisplayUrl: string;

  if (params.useSampleCabinet) {
    const { existsSync } = await import("node:fs");
    const sampleCandidates = [
      path.resolve(process.cwd(), "client/public/images/demo-cabinet.jpg"),
      path.resolve(process.cwd(), "dist/public/images/demo-cabinet.jpg"),
    ];
    const resolvedSample = sampleCandidates.find((candidate) => existsSync(candidate));
    if (!resolvedSample) {
      throw new Error("Sample cabinet image is missing from this deployment.");
    }
    buffer = await readFile(resolvedSample);
    publicDisplayUrl = "/images/demo-cabinet.jpg";
  } else if (params.imageDataUrl) {
    const parsed = parseDataUrl(params.imageDataUrl);
    buffer = parsed.buffer;
    mimeType = parsed.mimeType;
    publicDisplayUrl = "";
  } else {
    throw new Error("Provide a captured camera frame, uploaded photo, or select the sample cabinet.");
  }

  // Persist a display URL when storage is configured. Vision always receives an
  // inline data URL so scans work without Manus object storage or a public CDN.
  const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const uploaded = await storagePutPublic(`cabinet-scans/shelf.${ext}`, buffer, mimeType);
  if (!publicDisplayUrl) {
    publicDisplayUrl = uploaded.url;
  }
  const visionImageUrl = bufferToDataUrl(buffer, mimeType);

  const model = await resolveProjectModel(true);
  const dietaryClause = params.dietaryNote?.trim()
    ? ` Honor this user preference: "${params.dietaryNote.trim()}".`
    : "";

  const runVision = async (withSchema: boolean) =>
    invokeLLM({
      model,
      messages: [
        {
          role: "system",
          content:
            "You are SHELF LIFE's visual culinary director. Inspect the user's cabinet, pantry shelf, or fridge photograph carefully. Identify every clearly visible food ingredient, jar, bottle, box, spice, can, or fresh produce item—do not hallucinate unseen specialty proteins. Then craft 4 delicious, realistic, high-match recipes using primarily what is visibly on the shelf (assuming only universal basics like salt, pepper, and water). Explicitly separate `haveIngredients` (seen on the shelf) from `missingIngredients` (optional or few extras needed) and compute an honest `matchPercent` (0-100). Output strict JSON.",
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Look closely at this kitchen cabinet / shelf photo. List every visible ingredient you spot, write a crisp 1-sentence editorial summary of the shelf, and suggest 4 distinct cookable recipes ordered from highest shelf match to lowest.${dietaryClause}`,
            },
            {
              type: "image_url",
              image_url: {
                url: visionImageUrl,
                detail: "high",
              },
            },
          ],
        },
      ],
      ...(withSchema
        ? {
            response_format: {
              type: "json_schema" as const,
              json_schema: CABINET_SCAN_SCHEMA,
            },
          }
        : {}),
    });

  let resp = await runVision(true);
  let rawText = typeof resp.choices?.[0]?.message?.content === "string"
    ? resp.choices[0].message.content
    : "";

  // Per Webdev LLM guide: if response_format yields empty content, retry once without response_format
  if (!rawText.trim()) {
    resp = await runVision(false);
    rawText = typeof resp.choices?.[0]?.message?.content === "string"
      ? resp.choices[0].message.content
      : "";
  }

  if (!rawText.trim()) {
    throw new Error("Cabinet vision returned an empty response. Please try another photo.");
  }

  const parsed = extractJsonFromLlmText(rawText) as {
    shelfSummary?: string;
    detectedIngredients?: DetectedIngredient[];
    suggestedRecipes?: unknown[];
  };

  return {
    imageUrl: publicDisplayUrl,
    shelfSummary:
      parsed.shelfSummary || "Scanned your shelf and matched ingredients to cookable dishes.",
    detectedIngredients: (parsed.detectedIngredients || []).map((d) => ({
      name: d.name,
      category: d.category || "Pantry",
      quantityHint: d.quantityHint || "",
      confidence: d.confidence || "high",
    })),
    suggestedRecipes: normalizeSuggestedRecipes(parsed.suggestedRecipes || []),
  };
}

/**
 * Re-generate shelf-matched recipes when the user edits, adds, or removes detected ingredients.
 */
export async function suggestRecipesFromShelfIngredients(
  ingredients: string[],
  dietaryNote?: string
): Promise<CabinetSuggestedRecipe[]> {
  const cleanList = ingredients.map((i) => i.trim()).filter(Boolean);
  if (cleanList.length === 0) return [];

  const model = await resolveProjectModel(false);
  const dietaryClause = dietaryNote?.trim()
    ? ` Honor this dietary/craving note: "${dietaryNote.trim()}".`
    : "";

  const resp = await invokeLLM({
    model,
    messages: [
      {
        role: "system",
        content:
          "You are SHELF LIFE's culinary engine. Given the exact list of ingredients currently on the user's cabinet shelf, craft 4 creative, genuinely delicious, cookable recipes maximizing what they already have. Separate `haveIngredients` (from their list) vs `missingIngredients` (anything extra beyond salt/pepper/water) and compute accurate `matchPercent`. Output strict JSON.",
      },
      {
        role: "user",
        content: `My shelf currently has: ${cleanList.join(", ")}.${dietaryClause} Suggest 4 ranked recipes.`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "shelf_ingredient_suggestions",
        strict: true,
        schema: {
          type: "object",
          properties: {
            suggestedRecipes: CABINET_SCAN_SCHEMA.schema.properties.suggestedRecipes,
          },
          required: ["suggestedRecipes"],
          additionalProperties: false,
        },
      },
    },
  });

  const rawText = typeof resp.choices?.[0]?.message?.content === "string"
    ? resp.choices[0].message.content
    : "";
  const parsed = extractJsonFromLlmText(rawText) as { suggestedRecipes?: unknown[] };
  return normalizeSuggestedRecipes(parsed.suggestedRecipes || []);
}
