import { z } from "zod";

export const recipeIngredientSchema = z.object({
  id: z.string().min(1),
  amount: z.string().default(""),
  unit: z.string().default(""),
  item: z.string().min(1),
  note: z.string().optional().default(""),
});

export const recipeStepSchema = z.object({
  id: z.string().min(1),
  stepNumber: z.number().int().min(1),
  title: z.string().optional().default(""),
  instruction: z.string().min(1),
  timerMinutes: z.number().int().min(0).optional(),
});

export const recipeSourceTypeSchema = z.enum([
  "manual",
  "web_search",
  "url_import",
  "cabinet_scan",
]);

export const recipeDifficultySchema = z.enum(["Easy", "Medium", "Chef"]);

export const detectedIngredientSchema = z.object({
  name: z.string().min(1),
  category: z.string().default("Pantry"),
  quantityHint: z.string().optional().default(""),
  confidence: z.enum(["high", "medium", "low"]).default("high"),
});

export const cabinetSuggestedRecipeSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subtitle: z.string().default(""),
  description: z.string().default(""),
  prepMinutes: z.number().int().min(0).default(10),
  cookMinutes: z.number().int().min(0).default(20),
  servings: z.number().int().min(1).default(2),
  difficulty: recipeDifficultySchema.default("Easy"),
  cuisine: z.string().default("Modern"),
  tags: z.array(z.string()).default([]),
  matchPercent: z.number().int().min(0).max(100),
  haveIngredients: z.array(z.string()).default([]),
  missingIngredients: z.array(z.string()).default([]),
  ingredients: z.array(recipeIngredientSchema),
  steps: z.array(recipeStepSchema),
  chefNote: z.string().optional().default(""),
});

export type RecipeIngredient = z.infer<typeof recipeIngredientSchema>;
export type RecipeStep = z.infer<typeof recipeStepSchema>;
export type RecipeSourceType = z.infer<typeof recipeSourceTypeSchema>;
export type RecipeDifficulty = z.infer<typeof recipeDifficultySchema>;
export type DetectedIngredient = z.infer<typeof detectedIngredientSchema>;
export type CabinetSuggestedRecipe = z.infer<typeof cabinetSuggestedRecipeSchema>;

export interface RecipeDTO {
  id: number;
  userId: number | null;
  title: string;
  subtitle: string | null;
  description: string | null;
  imageUrl: string | null;
  sourceType: RecipeSourceType;
  sourceUrl: string | null;
  sourceName: string | null;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  difficulty: RecipeDifficulty;
  cuisine: string | null;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  notes: string | null;
  isFavorite: boolean;
  collectionIds: number[];
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionDTO {
  id: number;
  userId: number | null;
  name: string;
  slug: string;
  description: string | null;
  accentColor: string;
  sortOrder: number;
  recipeCount: number;
  createdAt: Date;
}

export interface InternetRecipeCandidate {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string | null;
  sourceUrl: string;
  sourceName: string;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  difficulty: RecipeDifficulty;
  cuisine: string;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: RecipeStep[];
  notes?: string;
}

/**
 * Parse a culinary amount string ("1 1/2", "3/4", "2.5", "1-2") into a numeric value if possible,
 * scale it by ratio, and format cleanly back into crisp kitchen fractions.
 */
const FRACTION_MAP: Array<[number, string]> = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

const UNICODE_FRACTIONS: Record<string, number> = {
  "⅛": 0.125,
  "¼": 0.25,
  "⅓": 1 / 3,
  "⅜": 0.375,
  "½": 0.5,
  "⅝": 0.625,
  "⅔": 2 / 3,
  "¾": 0.75,
  "⅞": 0.875,
};

export function parseCulinaryNumber(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;

  // Handle single unicode fraction or mixed unicode fraction e.g. "1 ½" or "1½"
  const unicodeMatch = s.match(/^(\d+)?\s*([⅛¼⅓⅜½⅝⅔¾⅞])$/);
  if (unicodeMatch) {
    const whole = unicodeMatch[1] ? Number(unicodeMatch[1]) : 0;
    const frac = UNICODE_FRACTIONS[unicodeMatch[2]] ?? 0;
    return whole + frac;
  }

  // Mixed fraction e.g. "1 1/2"
  const mixedMatch = s.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixedMatch) {
    const denom = Number(mixedMatch[3]);
    if (denom === 0) return null;
    return Number(mixedMatch[1]) + Number(mixedMatch[2]) / denom;
  }

  // Simple fraction e.g. "3/4"
  const fracMatch = s.match(/^(\d+)\/(\d+)$/);
  if (fracMatch) {
    const denom = Number(fracMatch[2]);
    if (denom === 0) return null;
    return Number(fracMatch[1]) / denom;
  }

  // Plain decimal / integer
  if (/^\d+(?:\.\d+)?$/.test(s)) {
    return Number(s);
  }

  return null;
}

export function formatCulinaryNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "";
  const whole = Math.floor(value);
  const remainder = value - whole;

  if (remainder < 0.06) {
    return String(Math.max(1, whole));
  }
  if (remainder > 0.94) {
    return String(whole + 1);
  }

  let bestGlyph: string | null = null;
  let bestDiff = 0.065;
  for (const [fracVal, glyph] of FRACTION_MAP) {
    const diff = Math.abs(remainder - fracVal);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestGlyph = glyph;
    }
  }
  if (bestGlyph) {
    return whole > 0 ? `${whole} ${bestGlyph}` : bestGlyph;
  }

  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function scaleIngredientAmount(amount: string, multiplier: number): string {
  const trimmed = amount.trim();
  if (!trimmed || Math.abs(multiplier - 1) < 0.001) return trimmed;

  // Handle ranges like "1-2" or "2–3"
  const rangeMatch = trimmed.match(/^(.+?)\s*([-–])\s*(.+)$/);
  if (rangeMatch) {
    const left = parseCulinaryNumber(rangeMatch[1]);
    const right = parseCulinaryNumber(rangeMatch[3]);
    if (left !== null && right !== null) {
      return `${formatCulinaryNumber(left * multiplier)}${rangeMatch[2]}${formatCulinaryNumber(right * multiplier)}`;
    }
  }

  const parsed = parseCulinaryNumber(trimmed);
  if (parsed === null) return trimmed;
  return formatCulinaryNumber(parsed * multiplier);
}

export function slugifyCollectionName(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120) || "shelf"
  );
}
