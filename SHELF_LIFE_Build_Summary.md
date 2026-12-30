# SHELF LIFE — Build Summary

**Project:** SHELF LIFE (`shelflife`)
**Location:** `/home/ubuntu/shelflife`
**Stack:** React 19, Tailwind CSS 4, Wouter, tRPC 11, Express, Drizzle ORM, Managed MySQL, Manus Object Storage, Manus Built-in Multimodal LLM
**Concept:** A play on words—*your shelf, brought to life*. Keep curated recipe collections ("Shelves"), pull recipes off the internet instantly from the search bar, point a camera at your kitchen cabinet to generate matched recipes from what sits on your shelf, or write your own house recipes.

---

## 1. Visual Identity & Editorial System

Designed in a **Swiss-Brutalist Culinary Editorial** language—high-contrast typographic tension paired with minimal functional geometry:

| Token | Value | Role |
| --- | --- | --- |
| Warm Bone | `#F6F4EE` | Primary archive canvas |
| Cast Iron | `#0D0D0D` | 1px hairlines, primary ink, active states |
| Stone | `#EAE6DC` | Secondary panels, shelf cards |
| Chili Vermilion | `#FF3B1F` | Primary action accent & shelf bar |
| Acid Herb | `#D9F94E` | Cabinet Vision match-percentage signal |

- **Typography:** `Space Grotesk` (bold architectural display & UI chrome), `Instrument Serif` regular/italic (editorial dish titles & playful juxtapositions), and `JetBrains Mono` (tabular timestamps, shelf counts, match percentages, and fraction measurements).
- **Custom Generated Assets:** Brand icon (`assets/images/icon.png` wired in `app.config.ts`), sample stocked pantry cabinet photo (`client/public/images/demo-cabinet.jpg`), and three editorial dish photographs (`dish-chili-crisp-noodles.jpg`, `dish-charred-chickpeas.jpg`, `dish-burnt-tomato-rigatoni.jpg`), all compressed to progressive web JPEGs (~200–290 KB each).

---

## 2. Database Schema & Persistence (`drizzle/schema.ts`, `server/db.ts`)

Provisioned and migrated on Managed MySQL (`drizzle/0001_curvy_expediter.sql`):

- `collections` — Named recipe shelves with slug, description, accent color, and sort order.
- `recipes` — Full culinary records storing structured JSON ingredients and steps, prep/cook times, servings, difficulty, cuisine, tags, photo URL, source type (`manual`, `web_search`, `url_import`, `cabinet_scan`), source attribution, notes, and favorite state.
- `recipe_collections` — Many-to-many join table assigning any recipe to multiple shelves.
- `cabinet_scans` — Persistent history of scanned cabinet photos, editorial shelf summaries, detected ingredients, and match-ranked recipe recommendations.
- `app_meta` — Idempotent seed tracking (`starter_seed_v1`) that populates four starter shelves (*15-Min Heat*, *Pantry Staples*, *Sunday Stove*, *Scanned Picks*) and three curated starter recipes on first boot without duplicating data on restarts.

---

## 3. Backend Services & tRPC API (`server/routers.ts`)

- **Collections (`collections.*`):** `list`, `create`, `rename`, `delete`.
- **Recipes (`recipes.*`):** `list` (with text search, shelf filter, source filter, favorites, and tag filters), `getById`, `create`, `update`, `delete`, `toggleFavorite`, `setCollections`, and `uploadPhoto` (uploads JPEG/PNG/WebP directly to Manus public object storage).
- **Instant Internet Search & URL Download (`internet.search`, `internet.importUrl`, `server/services/recipeParser.ts`):**
  - Accepts either a direct recipe URL or a natural-language dish/ingredient query in one unified search bar.
  - Validates URLs against private/loopback/link-local networks (SSRF protection).
  - Extracts `schema.org/Recipe` JSON-LD (including `@graph` and `HowToSection` structures) with automatic LLM structured-extraction fallback for non-standard pages.
  - Combines live web recipe scraping, TheMealDB lookup, and Manus LLM culinary synthesis so every search returns structured, one-click downloadable recipes.
- **Cabinet Vision Scanner (`cabinet.scan`, `cabinet.resuggest`, `cabinet.listScans`, `server/services/cabinetVision.ts`):**
  - Uploads captured camera frames, uploaded pantry photos, or the built-in sample cabinet to Manus Object Storage and generates a short-lived signed URL for multimodal Vision LLM inspection.
  - Returns an editable inventory of detected shelf items plus 4 match-ranked recipes separating `haveIngredients` from `missingIngredients`.
  - Supports instant re-matching (`cabinet.resuggest`) whenever the user adds, removes, or adjusts detected items or dietary notes.

---

## 4. Frontend Views (`client/src/pages/`)

Declared in `client/public/manus-routes.json`:

1. **`/` (`Home.tsx`):** Editorial archive with the dual-mode Search Bar (instant local filtering + live internet recipe search/URL import drawer with one-click *Save to Shelf*), horizontal Collections shelf rail with inline shelf creation/deletion, source/favorite filters, and crisp recipe index cards.
2. **`/scan` (`CabinetScan.tsx`):** Live `getUserMedia` rear/front camera viewfinder with Swiss registration corners, photo file upload, one-click *Try Sample Cabinet* demo, editable shelf-ingredient tag strip with *Re-match Recipes*, match-ranked recipe cards with Have vs. Missing badges, and one-click save into any collection.
3. **`/new` & `/recipe/:id/edit` (`RecipeEditor.tsx`):** Full custom recipe entry and editing workspace featuring dish photo upload, collection shelf assignment, quick URL auto-fill, structured ingredient rows + bulk multi-line ingredient paste, and timed preparation steps.
4. **`/recipe/:id` (`RecipeDetail.tsx`):** Distraction-free reading sheet with real-time serving-size scaling (`shared/recipeTypes.ts` culinary fraction engine), interactive ingredient check-offs, built-in step countdown timers, collection reassignment, and full-screen high-contrast **Cook Mode**.

---

## 5. Verification & Checkpoint

- **TypeScript:** `pnpm check` (`tsc --noEmit`) passed with 0 errors.
- **Automated Tests:** `pnpm test` passed all **8 test files / 133 tests**, including 10 dedicated unit tests in `server/recipeParser.test.ts` covering culinary fraction parsing/scaling, SSRF URL blocking, ISO-8601 duration parsing, ingredient-line tokenization, and `@graph` JSON-LD extraction. Caught and fixed a nearest-fraction selection bug in `formatCulinaryNumber`.
- **Production Build:** `pnpm build` succeeded cleanly (Vite frontend + esbuild server bundle).
- **Live Server Verification:** Running via Manus runtime dev-commands on port 3000; verified HTTP 200 on `/`, `/api/health`, `/manus-routes.json`, starter seeded collections/recipes, live `internet.search`, and live `cabinet.resuggest`.
- **Version History:** Committed and pushed to Managed Git `main` as a recorded Manus checkpoint (`auto_publish: false`).
