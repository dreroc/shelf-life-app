import { describe, expect, it } from "vitest";
import {
  formatCulinaryNumber,
  parseCulinaryNumber,
  scaleIngredientAmount,
  slugifyCollectionName,
} from "../shared/recipeTypes";
import {
  assertSafeHttpUrl,
  extractJsonFromLlmText,
  extractRecipeFromJsonLdHtml,
  parseIngredientLine,
  parseIsoDurationMinutes,
} from "./services/recipeParser";

describe("shared/recipeTypes culinary scaling", () => {
  it("parses whole numbers, decimals, simple fractions, mixed fractions, and unicode fractions", () => {
    expect(parseCulinaryNumber("2")).toBe(2);
    expect(parseCulinaryNumber("1.5")).toBe(1.5);
    expect(parseCulinaryNumber("3/4")).toBe(0.75);
    expect(parseCulinaryNumber("1 1/2")).toBe(1.5);
    expect(parseCulinaryNumber("½")).toBe(0.5);
    expect(parseCulinaryNumber("1 ½")).toBe(1.5);
    expect(parseCulinaryNumber("to taste")).toBeNull();
  });

  it("formats scaled quantities into clean kitchen fractions", () => {
    expect(formatCulinaryNumber(0.5)).toBe("½");
    expect(formatCulinaryNumber(1.25)).toBe("1 ¼");
    expect(formatCulinaryNumber(2.666)).toBe("2 ⅔");
    expect(formatCulinaryNumber(3)).toBe("3");
  });

  it("scales single values, fractions, and numeric ranges while leaving non-numeric amounts untouched", () => {
    expect(scaleIngredientAmount("1/2", 2)).toBe("1");
    expect(scaleIngredientAmount("1 1/2", 0.5)).toBe("¾");
    expect(scaleIngredientAmount("2-3", 2)).toBe("4-6");
    expect(scaleIngredientAmount("pinch", 3)).toBe("pinch");
    expect(scaleIngredientAmount("3/4", 1)).toBe("3/4");
  });

  it("slugifies collection shelf names cleanly", () => {
    expect(slugifyCollectionName("Weeknight Heavy Rotation!")).toBe(
      "weeknight-heavy-rotation"
    );
    expect(slugifyCollectionName("   ")).toBe("shelf");
  });
});

describe("server/services/recipeParser SSRF & helpers", () => {
  it("allows public http and https URLs", () => {
    const u = assertSafeHttpUrl("https://cooking.example.com/recipes/rigatoni");
    expect(u.hostname).toBe("cooking.example.com");
  });

  it("rejects private, loopback, link-local, and non-HTTP URLs", () => {
    const blocked = [
      "http://localhost:3000/api",
      "http://127.0.0.1/admin",
      "http://10.0.0.5/secret",
      "http://192.168.1.10/router",
      "http://169.254.169.254/latest/meta-data",
      "http://172.16.0.1/internal",
      "file:///etc/passwd",
      "javascript:alert(1)",
    ];
    for (const url of blocked) {
      expect(() => assertSafeHttpUrl(url)).toThrow();
    }
  });

  it("parses ISO-8601 and human durations into minutes", () => {
    expect(parseIsoDurationMinutes("PT15M")).toBe(15);
    expect(parseIsoDurationMinutes("PT1H30M")).toBe(90);
    expect(parseIsoDurationMinutes("P0DT0H45M")).toBe(45);
    expect(parseIsoDurationMinutes("25 min")).toBe(25);
    expect(parseIsoDurationMinutes(40)).toBe(40);
  });

  it("parses free-text ingredient lines into structured amount, unit, item, and note", () => {
    const a = parseIngredientLine("1 1/2 cups of cherry tomatoes, halved");
    expect(a.amount).toBe("1 1/2");
    expect(a.unit).toBe("cups");
    expect(a.item).toBe("cherry tomatoes");
    expect(a.note).toBe("halved");

    const b = parseIngredientLine("3 cloves garlic, thinly sliced");
    expect(b.amount).toBe("3");
    expect(b.unit).toBe("cloves");
    expect(b.item).toBe("garlic");
    expect(b.note).toBe("thinly sliced");

    const c = parseIngredientLine("Kosher salt");
    expect(c.amount).toBe("");
    expect(c.unit).toBe("");
    expect(c.item).toBe("Kosher salt");
  });

  it("extracts structured JSON from fenced or raw LLM text", () => {
    expect(extractJsonFromLlmText('```json\n{"ok":true}\n```')).toEqual({ ok: true });
    expect(extractJsonFromLlmText('Here is JSON: {"title":"Pasta"}')).toEqual({
      title: "Pasta",
    });
  });

  it("extracts schema.org/Recipe from @graph JSON-LD with HowToSection and timers", () => {
    const sampleHtml = `
      <!doctype html>
      <html>
        <head>
          <meta property="og:image" content="https://cdn.example.com/fallback.jpg" />
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                { "@type": "WebSite", "name": "Test Kitchen" },
                {
                  "@type": "Recipe",
                  "name": "Charred Lemon &amp; Garlic Spaghetti",
                  "description": "Bright pantry pasta finished with olive oil.",
                  "image": { "@type": "ImageObject", "url": "https://cdn.example.com/pasta.jpg" },
                  "prepTime": "PT10M",
                  "cookTime": "PT15M",
                  "recipeYield": "4 servings",
                  "recipeCuisine": "Italian",
                  "recipeCategory": "Dinner",
                  "keywords": "pasta, pantry, quick",
                  "recipeIngredient": [
                    "1 lb spaghetti",
                    "4 cloves garlic, thinly sliced",
                    "1/3 cup extra-virgin olive oil"
                  ],
                  "recipeInstructions": [
                    {
                      "@type": "HowToSection",
                      "name": "Cook Pasta",
                      "itemListElement": [
                        {
                          "@type": "HowToStep",
                          "text": "Boil spaghetti in salted water for 9 minutes until al dente."
                        },
                        {
                          "@type": "HowToStep",
                          "text": "Toss pasta with garlic oil, lemon zest, and pasta water."
                        }
                      ]
                    }
                  ]
                }
              ]
            }
          </script>
        </head>
        <body></body>
      </html>
    `;

    const extracted = extractRecipeFromJsonLdHtml(
      sampleHtml,
      "https://www.example.com/charred-lemon-spaghetti"
    );

    expect(extracted).not.toBeNull();
    expect(extracted?.title).toBe("Charred Lemon & Garlic Spaghetti");
    expect(extracted?.sourceName).toBe("example.com");
    expect(extracted?.imageUrl).toBe("https://cdn.example.com/pasta.jpg");
    expect(extracted?.prepMinutes).toBe(10);
    expect(extracted?.cookMinutes).toBe(15);
    expect(extracted?.servings).toBe(4);
    expect(extracted?.difficulty).toBe("Easy");
    expect(extracted?.ingredients).toHaveLength(3);
    expect(extracted?.ingredients[0]).toMatchObject({
      amount: "1",
      unit: "lb",
      item: "spaghetti",
    });
    expect(extracted?.steps).toHaveLength(2);
    expect(extracted?.steps[0]).toMatchObject({
      stepNumber: 1,
      title: "Cook Pasta",
      timerMinutes: 9,
    });
  });
});
