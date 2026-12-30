# SHELF LIFE — Architecture & Design

## Product Overview
**SHELF LIFE** is a full-stack recipe collection and culinary intelligence web app built with React 19, Tailwind CSS 4, Express, tRPC 11, Drizzle ORM (MySQL), Manus Object Storage, and Manus Built-in LLM Vision & Structured Extraction.

## Visual & Brand Design System

- **Design Movement**: Swiss-Brutalist Culinary Editorial — fusing Massimo Vignelli grid rigor, NYC gallery poster typography, and tactile modern cookbook minimalism.
- **Core Principles**:
  1. **Typographic Juxtaposition as Structure**: Pairing tight-tracked uppercase geometric sans (`Space Grotesk`) with crisp italic editorial serif (`Instrument Serif`) and technical monospace (`JetBrains Mono`) to accentuate culinary wordplay (`SHELF` / *life*, `STOCK → STOVE`, `HAVE` / *need*).
  2. **Graphically Explosive, Spatially Minimal**: Generous warm-bone negative space intersected by stark `1.5px` cast-iron hairline rules, architectural shelf dividers, and high-voltage accent blocks rather than soft shadows or rounded SaaS cards.
  3. **Shelf-as-Navigation Metaphor**: Collections behave as physical kitchen shelves with horizontal ledges; the camera scanner frames the user's cabinet with architectural viewfinder crop marks and crisp ingredient tags.
  4. **Zero-Friction Utility**: Every primary capability—Search/Download from Internet, Camera Cabinet Scan, and Enter Own Recipe—is one click away from the sticky editorial command bar.
- **Color Philosophy**:
  - Canvas: Warm Cookbook Bone `#F6F4EE` (tactile, daylight-warm paper that makes food photography pop).
  - Ink: Cast-Iron Black `#0D0D0D` (uncompromising contrast and crisp rules).
  - Secondary Stone: `#EAE6DC` (recessed panels, shelf ledges, input wells).
  - Muted Metadata Ink: `#6B665D` (tabular specs, timestamps, subtitles).
  - Signature Brand Color: **Chili Vermilion `#FF3B1F`** — urgent, appetizing NYC poster red-orange used for primary actions, live scan reticles, and wordmark shelf bars.
  - Match Signal: **Acid Herb `#D9F94E`** — high-visibility badge ink for "ON SHELF" matched ingredients and 80%+ match scores.
- **Layout Paradigm**: Asymmetric editorial broadsheet. Top sticky command strip with wordmark, instant omnibar (filter local OR pull from internet), and direct mode triggers (`SCAN CABINET`, `+ NEW RECIPE`). Below: a full-width typographic hero shelf-rule with horizontal collection shelf rail, followed by an asymmetric 12-column editorial gallery (featured large plate + crisp index cards). Dynamic pages (`/scan`, `/recipe/:id`, `/new`) adopt focused split-screen studio layouts.
- **Signature Elements**:
  1. **The Shelf Bar**: A bold `3px` Chili Vermilion horizontal line under `SHELF` and active collection tabs.
  2. **Viewfinder Brackets**: Minimal L-shaped corner reticles framing cabinet photos, camera feeds, and active match badges.
  3. **Index Numbering**: Monospace catalog codes (`NO. 001`, `01 / 06`, `6/7 ON SHELF`) giving every recipe the tactile permanence of a curated NYC print monograph.
- **Interaction Philosophy**: Instant, tactile, zero-latency feedback—crisp border inversions on hover (`bg-[#0D0D0D] text-[#F6F4EE]`), satisfying strikethrough animations when checking off ingredients, and real-time serving-size math scaling.
- **Animation**: Fast, mechanical Swiss precision (`150ms–240ms cubic-bezier(0.22, 1, 0.36, 1)`). Smooth viewfinder scan-line sweep during AI cabinet recognition and crisp Framer Motion view transitions without bouncy gimmicks.
- **Typography System**:
  - Display Sans: `Space Grotesk` (600, 700), uppercase tracking `-0.03em` for bold graphic headlines.
  - Editorial Serif: `Instrument Serif` (400 regular & italic) for poetic juxtaposition, recipe titles, and pull-quotes.
  - Technical Mono: `JetBrains Mono` (400, 500, 600) for quantities, cook times, match percentages, and catalog numbers.
- **Brand Essence**: *SHELF LIFE turns what's already on your cabinet shelf into tonight's dinner—a stark editorial recipe archive with instant internet import and camera pantry vision.* Personality: **Graphic, Razor-Sharp, Appetizing.**
- **Brand Voice**: Witty, concise culinary wordplay with zero generic filler.
  - *"DON'T LET GOOD STOCK DIE ON THE SHELF."*
  - *"POINT AT THE CABINET. COOK WHAT'S ALREADY THERE."*
- **Wordmark & Logo**: Custom geometric SVG lockup featuring bold uppercase **`SHELF`** resting directly atop a Chili Vermilion architectural shelf line with italic serif ***life*** suspended beneath and subtle viewfinder bracket marks.
- **Signature Brand Color**: Chili Vermilion (`#FF3B1F`).

## Application Architecture

### Database Schema (`drizzle/schema.ts` — MySQL)
1. `collections` — Named recipe shelves (`id`, `userId`, `name`, `slug`, `description`, `accentColor`, `sortOrder`, `createdAt`).
2. `recipes` — Structured recipes (`id`, `userId`, `title`, `subtitle`, `description`, `imageUrl`, `sourceType` enum `['manual','web_search','url_import','cabinet_scan']`, `sourceUrl`, `sourceName`, `prepMinutes`, `cookMinutes`, `servings`, `difficulty`, `cuisine`, `tagsJson`, `ingredientsJson`, `stepsJson`, `notes`, `isFavorite`, `createdAt`, `updatedAt`).
3. `recipeCollections` — Many-to-many join (`recipeId`, `collectionId`).
4. `cabinetScans` — History of camera/photo shelf scans (`id`, `userId`, `imageUrl`, `detectedIngredientsJson`, `suggestedRecipesJson`, `createdAt`).

Note: Works out-of-the-box for both signed-in users (scoped by `userId`) and immediate guest/first-visit exploration (owner/public workspace recipes seeded once idempotently via a `seed_version` marker or first-run check so the archive is immediately alive with curated editorial recipes, while all mutations persist cleanly to MySQL).

### Backend API (`server/routers.ts` — tRPC)
- `collections`: `list`, `create`, `rename`, `delete`
- `recipes`: `list` (with search, collection filter, source filter, favorite filter), `getById`, `create`, `update`, `delete`, `toggleFavorite`, `setCollections`, `uploadPhoto` (uploads base64 image to Manus public object storage `/manus-storage/public/...`)
- `internet`:
  - `searchRecipes`: Takes a natural-language query from the instant search bar, searches live web recipe pages (via DuckDuckGo HTML/lite search + real recipe page JSON-LD `schema.org/Recipe` extraction with LLM structured fallback), returning rich downloadable recipe previews AND instant one-click full recipe download/import!
  - `importFromUrl`: Fetches any recipe URL directly, parses JSON-LD `schema.org/Recipe` (and falls back to LLM structured extraction from cleaned page text), downloads/preserves image URL, and returns a structured recipe ready to save to a collection.
- `cabinet`:
  - `scanImage`: Accepts a captured camera frame or uploaded pantry/cabinet photo (base64 data URL), stores it in Manus public storage, runs a multimodal Vision LLM call with strict JSON schema to detect every visible ingredient on the shelf (with confidence & category) AND generate 4 tailored, cookable recipes matched to those exact shelf items (explicitly separating `haveIngredients` vs `missingIngredients` and `matchPercent`), saves the scan in `cabinetScans`, and returns everything with one-click "Save to Collection".
  - `suggestFromIngredients`: Re-generates or refines recipe recommendations if the user edits/adds/removes detected shelf ingredients after scanning!
  - `listScans`: Returns recent cabinet scans so users can revisit past shelf snapshots.

### Frontend Routes (`client/src/App.tsx` & `client/public/manus-routes.json`)
- `/` — Editorial Recipe Archive & Instant Omnibar (Collections shelf rail, live filter + instant Internet Recipe Search/Download drawer, asymmetric recipe grid)
- `/scan` — Cabinet Vision Studio (Live `getUserMedia` camera viewfinder with front/back camera switch, photo upload dropzone, one-click sample pantry photo demo, editable detected shelf tags, and match-ranked recipe suggestions with instant save)
- `/new` — Custom Recipe Authoring Studio (Structured ingredient builder, drag/reorder steps, collection assignment, photo upload, URL quick-import tab)
- `/recipe/:id` — Editorial Recipe Sheet & Focused Cook Mode (Serving-size multiplier with smart fraction math, interactive ingredient checkoffs, collection tagging, edit/delete, and full-screen step-by-step Cook Mode)
- `/recipe/:id/edit` — Edit existing recipe
