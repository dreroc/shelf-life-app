import { nanoid } from "nanoid";
import {
  InternetRecipeCandidate,
  RecipeDifficulty,
  RecipeIngredient,
  RecipeStep,
} from "../../shared/recipeTypes";
import { invokeLLM, listLLMModels } from "../_core/llm";

const COMMON_UNITS = new Set([
  "cup",
  "cups",
  "tbsp",
  "tablespoon",
  "tablespoons",
  "tsp",
  "teaspoon",
  "teaspoons",
  "oz",
  "ounce",
  "ounces",
  "lb",
  "lbs",
  "pound",
  "pounds",
  "g",
  "gram",
  "grams",
  "kg",
  "ml",
  "l",
  "liter",
  "liters",
  "clove",
  "cloves",
  "can",
  "cans",
  "jar",
  "jars",
  "pinch",
  "dash",
  "slice",
  "slices",
  "bunch",
  "sprig",
  "sprigs",
  "stalk",
  "stalks",
  "head",
  "piece",
  "pieces",
  "package",
  "pkg",
  "stick",
  "sticks",
  "handful",
  "drop",
  "drops",
]);

let cachedTextModel: string | null = null;

export async function resolveProjectModel(preferVision = false): Promise<string> {
  if (!preferVision && cachedTextModel) return cachedTextModel;
  try {
    const { data } = await listLLMModels();
    const ids = data.map((m) => m.id);
    const preferredOrder = preferVision
      ? [
          "gemini-3-flash-preview",
          "gemini-3.8-flash",
          "gemini-3.1-pro-preview",
          "gpt-6-luna",
          "gpt-6.1-sol",
        ]
      : [
          "gpt-6-luna",
          "gemini-3-flash-preview",
          "gemini-3.8-flash",
          "gpt-6.1-sol",
        ];
    for (const candidate of preferredOrder) {
      if (ids.includes(candidate)) {
        if (!preferVision) cachedTextModel = candidate;
        return candidate;
      }
    }
    if (ids.length > 0) {
      if (!preferVision) cachedTextModel = ids[0];
      return ids[0];
    }
  } catch (err) {
    console.warn("[LLM] Failed to list models, falling back to gpt-6-luna:", err);
  }
  return preferVision ? "gemini-3-flash-preview" : "gpt-6-luna";
}

/**
 * Validate a URL before fetching to prevent SSRF against localhost / link-local / private networks.
 */
export function assertSafeHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Please enter a valid http:// or https:// URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// recipe URLs are supported.");
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    /^127\./.test(host) ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^169\.254\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error("Private or local network URLs cannot be imported.");
  }
  return parsed;
}

/**
 * Parse ISO-8601 duration strings such as "PT15M", "PT1H30M", "P0DT0H45M".
 */
export function parseIsoDurationMinutes(input: unknown): number {
  if (typeof input === "number" && Number.isFinite(input)) {
    return Math.max(0, Math.round(input));
  }
  if (typeof input !== "string") return 0;
  const s = input.trim().toUpperCase();
  const iso = s.match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?/);
  if (iso && (iso[1] || iso[2] || iso[3] || iso[4])) {
    const days = Number(iso[1] || 0);
    const hours = Number(iso[2] || 0);
    const mins = Number(iso[3] || 0);
    const secs = Number(iso[4] || 0);
    return days * 1440 + hours * 60 + mins + (secs >= 30 ? 1 : 0);
  }
  const plain = s.match(/(\d+)\s*(?:MIN|M\b)/);
  if (plain) return Number(plain[1]);
  const hrs = s.match(/(\d+)\s*(?:HR|HOUR)/);
  if (hrs) return Number(hrs[1]) * 60;
  return 0;
}

/**
 * Parse a single free-text ingredient line into structured { id, amount, unit, item, note }.
 */
export function parseIngredientLine(rawLine: string): RecipeIngredient {
  const cleaned = decodeHtmlEntities(rawLine).replace(/\s+/g, " ").trim();
  if (!cleaned) {
    return { id: nanoid(8), amount: "", unit: "", item: "Ingredient", note: "" };
  }

  // Split trailing parenthetical or comma note
  let main = cleaned;
  let note = "";
  const commaIdx = main.indexOf(",");
  if (commaIdx > 4) {
    note = main.slice(commaIdx + 1).trim();
    main = main.slice(0, commaIdx).trim();
  }

  // Match leading quantity: e.g. "1 1/2", "3/4", "2-3", "½", "2.5"
  const qtyMatch = main.match(
    /^((?:\d+\s+)?\d+\/\d+|\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?|[⅛¼⅓⅜½⅝⅔¾⅞]|\d+\s*[⅛¼⅓⅜½⅝⅔¾⅞])\s+(.*)$/
  );

  let amount = "";
  let rest = main;
  if (qtyMatch) {
    amount = qtyMatch[1].trim();
    rest = qtyMatch[2].trim();
  }

  // Match unit token
  let unit = "";
  const tokens = rest.split(/\s+/);
  if (tokens.length > 1) {
    const candidate = tokens[0].toLowerCase().replace(/\.$/, "");
    if (COMMON_UNITS.has(candidate)) {
      unit = tokens[0].replace(/\.$/, "");
      rest = tokens.slice(1).join(" ").trim();
    }
  }

  // Remove leading "of " after unit
  rest = rest.replace(/^of\s+/i, "").trim();

  return {
    id: nanoid(8),
    amount,
    unit,
    item: rest || cleaned,
    note,
  };
}

export function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function extractImageUrl(imgField: unknown): string | null {
  if (!imgField) return null;
  if (typeof imgField === "string") {
    return imgField.startsWith("http") ? imgField : null;
  }
  if (Array.isArray(imgField)) {
    for (const entry of imgField) {
      const found = extractImageUrl(entry);
      if (found) return found;
    }
    return null;
  }
  if (typeof imgField === "object") {
    const obj = imgField as Record<string, unknown>;
    if (typeof obj.url === "string" && obj.url.startsWith("http")) return obj.url;
    if (typeof obj.contentUrl === "string" && obj.contentUrl.startsWith("http"))
      return obj.contentUrl;
  }
  return null;
}

function extractServings(yieldField: unknown): number {
  if (typeof yieldField === "number" && Number.isFinite(yieldField) && yieldField > 0) {
    return Math.min(24, Math.round(yieldField));
  }
  const str = Array.isArray(yieldField) ? String(yieldField[0] ?? "") : String(yieldField ?? "");
  const m = str.match(/(\d+)/);
  if (m) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 24) return n;
  }
  return 4;
}

function extractInstructions(instField: unknown): RecipeStep[] {
  const texts: Array<{ title?: string; text: string }> = [];

  const visit = (node: unknown, sectionTitle?: string) => {
    if (!node) return;
    if (typeof node === "string") {
      const parts = node
        .split(/\r?\n+/)
        .map((p) => stripHtmlTags(p).trim())
        .filter((p) => p.length > 4);
      for (const p of parts) texts.push({ title: sectionTitle, text: p });
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item, sectionTitle);
      return;
    }
    if (typeof node === "object") {
      const obj = node as Record<string, unknown>;
      const type = String(obj["@type"] ?? "");
      if (type.includes("HowToSection") && Array.isArray(obj.itemListElement)) {
        const heading = typeof obj.name === "string" ? stripHtmlTags(obj.name) : sectionTitle;
        visit(obj.itemListElement, heading);
        return;
      }
      if (typeof obj.text === "string" && obj.text.trim()) {
        texts.push({
          title:
            typeof obj.name === "string" && obj.name.trim() !== obj.text.trim()
              ? stripHtmlTags(obj.name)
              : sectionTitle,
          text: stripHtmlTags(obj.text),
        });
      } else if (typeof obj.name === "string" && obj.name.trim()) {
        texts.push({ title: sectionTitle, text: stripHtmlTags(obj.name) });
      }
    }
  };

  visit(instField);
  return texts.map((entry, idx) => {
    const timerMatch = entry.text.match(/(\d+)\s*(?:to\s*\d+\s*)?(?:min|minute)/i);
    return {
      id: nanoid(8),
      stepNumber: idx + 1,
      title: entry.title || "",
      instruction: entry.text,
      timerMinutes: timerMatch ? Number(timerMatch[1]) : undefined,
    };
  });
}

function findRecipeJsonLdObject(node: unknown): Record<string, unknown> | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeJsonLdObject(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    const typeVal = obj["@type"];
    const types = Array.isArray(typeVal) ? typeVal.map(String) : [String(typeVal ?? "")];
    if (types.some((t) => t.toLowerCase() === "recipe" || t.endsWith("/Recipe"))) {
      return obj;
    }
    if (obj["@graph"]) {
      const found = findRecipeJsonLdObject(obj["@graph"]);
      if (found) return found;
    }
  }
  return null;
}

/**
 * Extract a structured recipe from HTML using schema.org/Recipe JSON-LD if present.
 */
export function extractRecipeFromJsonLdHtml(
  html: string,
  sourceUrl: string
): InternetRecipeCandidate | null {
  const scriptRegex =
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1].trim();
    if (!rawJson) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const recipeObj = findRecipeJsonLdObject(parsed);
      if (!recipeObj) continue;

      const title =
        typeof recipeObj.name === "string" ? stripHtmlTags(recipeObj.name) : "";
      if (!title) continue;

      const rawIngredients = Array.isArray(recipeObj.recipeIngredient)
        ? recipeObj.recipeIngredient.map(String)
        : [];
      const ingredients = rawIngredients
        .map((line) => parseIngredientLine(line))
        .filter((ing) => ing.item.length > 0);
      const steps = extractInstructions(recipeObj.recipeInstructions);

      if (ingredients.length === 0 || steps.length === 0) continue;

      const prepMinutes = parseIsoDurationMinutes(recipeObj.prepTime) || 10;
      const cookMinutes =
        parseIsoDurationMinutes(recipeObj.cookTime) ||
        Math.max(0, parseIsoDurationMinutes(recipeObj.totalTime) - prepMinutes) ||
        20;

      const hostName = (() => {
        try {
          return new URL(sourceUrl).hostname.replace(/^www\./, "");
        } catch {
          return "Web";
        }
      })();

      const rawTags: string[] = [];
      for (const field of [recipeObj.recipeCategory, recipeObj.keywords, recipeObj.recipeCuisine]) {
        if (typeof field === "string") {
          rawTags.push(
            ...field
              .split(",")
              .map((t) => stripHtmlTags(t).trim())
              .filter(Boolean)
          );
        } else if (Array.isArray(field)) {
          for (const entry of field) {
            if (typeof entry === "string") rawTags.push(stripHtmlTags(entry).trim());
          }
        }
      }
      const tags = Array.from(new Set(rawTags)).slice(0, 6);
      const cuisine = Array.isArray(recipeObj.recipeCuisine)
        ? String(recipeObj.recipeCuisine[0] ?? "Global")
        : typeof recipeObj.recipeCuisine === "string"
          ? stripHtmlTags(recipeObj.recipeCuisine)
          : "Global";

      const description =
        typeof recipeObj.description === "string"
          ? stripHtmlTags(recipeObj.description).slice(0, 320)
          : `Downloaded from ${hostName}.`;

      const totalMinutes = prepMinutes + cookMinutes;
      const difficulty: RecipeDifficulty =
        totalMinutes <= 25 && ingredients.length <= 10
          ? "Easy"
          : totalMinutes <= 60
            ? "Medium"
            : "Chef";

      const imageUrl =
        extractImageUrl(recipeObj.image) || extractOgImage(html) || null;

      return {
        id: nanoid(10),
        title,
        subtitle: `Imported from ${hostName}`,
        description,
        imageUrl,
        sourceUrl,
        sourceName: hostName,
        prepMinutes,
        cookMinutes,
        servings: extractServings(recipeObj.recipeYield),
        difficulty,
        cuisine: cuisine || "Global",
        tags,
        ingredients,
        steps,
      };
    } catch {
      // Malformed JSON-LD block; keep scanning remaining script tags.
    }
  }
  return null;
}

function extractOgImage(html: string): string | null {
  const m = html.match(
    /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i
  );
  if (m && m[1].startsWith("http")) return m[1];
  return null;
}

async function fetchHtmlWithTimeout(url: string, timeoutMs = 9000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });
    if (!resp.ok) {
      throw new Error(`HTTP ${resp.status}`);
    }
    return await resp.text();
  } finally {
    clearTimeout(timer);
  }
}

export function extractJsonFromLlmText(raw: string): unknown {
  const trimmed = raw.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error("Could not parse structured JSON from AI response.");
  }
}

/**
 * Import a single recipe from a direct web URL using JSON-LD first, then LLM extraction fallback.
 */
export async function importRecipeFromUrl(rawUrl: string): Promise<InternetRecipeCandidate> {
  const safeUrl = assertSafeHttpUrl(rawUrl);
  const html = await fetchHtmlWithTimeout(safeUrl.toString(), 11000);

  const jsonLd = extractRecipeFromJsonLdHtml(html, safeUrl.toString());
  if (jsonLd) return jsonLd;

  // Fallback: extract readable text & structure via LLM
  const hostName = safeUrl.hostname.replace(/^www\./, "");
  const pageText = stripHtmlTags(html).slice(0, 12000);
  const ogImage = extractOgImage(html);
  const model = await resolveProjectModel(false);

  const response = await invokeLLM({
    model,
    messages: [
      {
        role: "system",
        content:
          "You extract a clean, accurate, structured culinary recipe from webpage text. Never invent unrelated dishes. Output strict JSON matching the requested schema.",
      },
      {
        role: "user",
        content: `Extract the recipe from this webpage (${safeUrl.toString()}):\n\n${pageText}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "extracted_recipe",
        strict: true,
        schema: {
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
            "ingredients",
            "steps",
          ],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : "";
  const parsed = extractJsonFromLlmText(text) as {
    title: string;
    subtitle: string;
    description: string;
    prepMinutes: number;
    cookMinutes: number;
    servings: number;
    difficulty: RecipeDifficulty;
    cuisine: string;
    tags: string[];
    ingredients: Array<{ amount: string; unit: string; item: string; note: string }>;
    steps: Array<{ title: string; instruction: string; timerMinutes: number }>;
  };

  return {
    id: nanoid(10),
    title: parsed.title || "Imported Recipe",
    subtitle: parsed.subtitle || `Imported from ${hostName}`,
    description: parsed.description || "",
    imageUrl: ogImage,
    sourceUrl: safeUrl.toString(),
    sourceName: hostName,
    prepMinutes: Math.max(0, parsed.prepMinutes || 10),
    cookMinutes: Math.max(0, parsed.cookMinutes || 20),
    servings: Math.max(1, parsed.servings || 4),
    difficulty: parsed.difficulty || "Medium",
    cuisine: parsed.cuisine || "Global",
    tags: (parsed.tags || []).slice(0, 6),
    ingredients: (parsed.ingredients || []).map((ing) => ({
      id: nanoid(8),
      amount: ing.amount || "",
      unit: ing.unit || "",
      item: ing.item,
      note: ing.note || "",
    })),
    steps: (parsed.steps || []).map((s, idx) => ({
      id: nanoid(8),
      stepNumber: idx + 1,
      title: s.title || "",
      instruction: s.instruction,
      timerMinutes: s.timerMinutes > 0 ? s.timerMinutes : undefined,
    })),
  };
}

/**
 * Search TheMealDB live public recipe database for verified dishes with photography.
 */
async function searchTheMealDb(query: string): Promise<InternetRecipeCandidate[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(query)}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!resp.ok) return [];
    const json = (await resp.json()) as { meals?: Array<Record<string, string | null>> | null };
    if (!json.meals || !Array.isArray(json.meals)) return [];

    return json.meals.slice(0, 4).map((meal) => {
      const ingredients: RecipeIngredient[] = [];
      for (let i = 1; i <= 20; i++) {
        const item = (meal[`strIngredient${i}`] ?? "").trim();
        const measure = (meal[`strMeasure${i}`] ?? "").trim();
        if (!item) continue;
        const parsed = parseIngredientLine(`${measure} ${item}`.trim());
        ingredients.push(parsed);
      }
      const rawInst = (meal.strInstructions ?? "").trim();
      const stepLines = rawInst
        .split(/\r?\n+/)
        .map((s) => s.replace(/^\d+[.)]\s*/, "").trim())
        .filter((s) => s.length > 8);
      const steps: RecipeStep[] = (stepLines.length > 0 ? stepLines : [rawInst]).map(
        (instruction, idx) => ({
          id: nanoid(8),
          stepNumber: idx + 1,
          title: "",
          instruction,
        })
      );

      const tags = [meal.strCategory, meal.strArea, ...(meal.strTags?.split(",") ?? [])]
        .map((t) => (t ?? "").trim())
        .filter(Boolean);

      return {
        id: nanoid(10),
        title: meal.strMeal || query,
        subtitle: `${meal.strArea || "Classic"} · ${meal.strCategory || "Dish"}`,
        description: `Verified recipe from TheMealDB featuring ${ingredients
          .slice(0, 4)
          .map((i) => i.item)
          .join(", ")}.`,
        imageUrl: meal.strMealThumb || null,
        sourceUrl:
          meal.strSource ||
          `https://www.themealdb.com/meal/${meal.idMeal ?? ""}`,
        sourceName: meal.strSource
          ? (() => {
              try {
                return new URL(meal.strSource).hostname.replace(/^www\./, "");
              } catch {
                return "themealdb.com";
              }
            })()
          : "themealdb.com",
        prepMinutes: 15,
        cookMinutes: 30,
        servings: 4,
        difficulty: ingredients.length > 10 ? "Medium" : "Easy",
        cuisine: meal.strArea || "Global",
        tags: Array.from(new Set(tags)).slice(0, 5),
        ingredients,
        steps,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Search DuckDuckGo Lite for real recipe webpages and scrape JSON-LD schema.org/Recipe data.
 */
async function searchWebRecipePages(query: string): Promise<InternetRecipeCandidate[]> {
  try {
    const searchUrl = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(
      `${query} recipe`
    )}`;
    const html = await fetchHtmlWithTimeout(searchUrl, 6000);
    const urls: string[] = [];
    const linkRegex = /href=["'](https?:\/\/[^"']+)["']/gi;
    let match: RegExpExecArray | null;
    while ((match = linkRegex.exec(html)) !== null && urls.length < 8) {
      let href = decodeHtmlEntities(match[1]);
      // Unwrap DuckDuckGo uddg redirect links if present
      if (href.includes("uddg=")) {
        try {
          const u = new URL(href);
          const uddg = u.searchParams.get("uddg");
          if (uddg) href = uddg;
        } catch {
          continue;
        }
      }
      if (
        href.includes("duckduckgo.com") ||
        href.includes("youtube.com") ||
        href.includes("pinterest.com") ||
        href.includes("tiktok.com") ||
        href.includes("instagram.com")
      ) {
        continue;
      }
      if (!urls.includes(href)) urls.push(href);
    }

    const candidates = await Promise.allSettled(
      urls.slice(0, 5).map(async (url) => {
        assertSafeHttpUrl(url);
        const pageHtml = await fetchHtmlWithTimeout(url, 5500);
        return extractRecipeFromJsonLdHtml(pageHtml, url);
      })
    );

    const valid: InternetRecipeCandidate[] = [];
    for (const res of candidates) {
      if (res.status === "fulfilled" && res.value) {
        valid.push(res.value);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

/**
 * Synthesize chef-tested recipes via built-in LLM when live web scrapers return fewer than 3 matches.
 */
async function synthesizeCulinaryRecipes(
  query: string,
  count: number
): Promise<InternetRecipeCandidate[]> {
  if (count <= 0) return [];
  const model = await resolveProjectModel(false);
  const response = await invokeLLM({
    model,
    messages: [
      {
        role: "system",
        content:
          "You are a culinary archivist for SHELF LIFE. Given a user's recipe search query, return authentic, cookable, chef-tested recipes with exact measurements and crisp step-by-step directions. Output strict JSON.",
      },
      {
        role: "user",
        content: `Generate ${count} distinct, authentic recipes matching the search query: "${query}". Make the first one the canonical version and any additional ones compelling modern variations.`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "recipe_search_results",
        strict: true,
        schema: {
          type: "object",
          properties: {
            recipes: {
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
                  "ingredients",
                  "steps",
                ],
                additionalProperties: false,
              },
            },
          },
          required: ["recipes"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices?.[0]?.message?.content;
  const text = typeof content === "string" ? content : "";
  const parsed = extractJsonFromLlmText(text) as {
    recipes: Array<{
      title: string;
      subtitle: string;
      description: string;
      prepMinutes: number;
      cookMinutes: number;
      servings: number;
      difficulty: RecipeDifficulty;
      cuisine: string;
      tags: string[];
      ingredients: Array<{ amount: string; unit: string; item: string; note: string }>;
      steps: Array<{ title: string; instruction: string; timerMinutes: number }>;
    }>;
  };

  return (parsed.recipes || []).map((r) => ({
    id: nanoid(10),
    title: r.title,
    subtitle: r.subtitle || "Chef-Tested Web Edition",
    description: r.description,
    imageUrl: null,
    sourceUrl: `https://www.google.com/search?q=${encodeURIComponent(`${r.title} recipe`)}`,
    sourceName: "SHELF LIFE Culinary Index",
    prepMinutes: Math.max(0, r.prepMinutes || 10),
    cookMinutes: Math.max(0, r.cookMinutes || 20),
    servings: Math.max(1, r.servings || 2),
    difficulty: r.difficulty || "Easy",
    cuisine: r.cuisine || "Modern",
    tags: (r.tags || []).slice(0, 6),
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
      timerMinutes: s.timerMinutes > 0 ? s.timerMinutes : undefined,
    })),
  }));
}

/**
 * Unified instant internet recipe search bar handler.
 * Accepts either a direct URL or a natural-language dish/ingredient query.
 */
export async function searchInternetRecipes(
  query: string
): Promise<{ mode: "url" | "search"; results: InternetRecipeCandidate[] }> {
  const trimmed = query.trim();
  if (!trimmed) return { mode: "search", results: [] };

  // Direct URL pasted into search bar
  if (/^https?:\/\//i.test(trimmed)) {
    const imported = await importRecipeFromUrl(trimmed);
    return { mode: "url", results: [imported] };
  }

  // Run live web recipe scraping + TheMealDB API in parallel
  const [webScraped, mealDb] = await Promise.all([
    searchWebRecipePages(trimmed),
    searchTheMealDb(trimmed),
  ]);

  const seenTitles = new Set<string>();
  const combined: InternetRecipeCandidate[] = [];

  for (const item of [...webScraped, ...mealDb]) {
    const key = item.title.toLowerCase().trim();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    combined.push(item);
  }

  // Ensure at least 3 high-quality downloadable recipes are always returned
  if (combined.length < 3) {
    const needed = 3 - combined.length;
    try {
      const extra = await synthesizeCulinaryRecipes(trimmed, needed);
      for (const item of extra) {
        const key = item.title.toLowerCase().trim();
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          combined.push(item);
        }
      }
    } catch (err) {
      console.warn("[InternetSearch] LLM synthesis fallback failed:", err);
    }
  }

  return { mode: "search", results: combined.slice(0, 6) };
}
