# SHELF LIFE — Product Requirements

## Core User Requirements
1. **Recipe Collections**:
   - Create, rename, delete, and filter personal recipe collections ("Shelves") and tags.
   - Assign any recipe to one or more collections and mark favorites.
   - Come pre-populated with a curated, idempotently seeded editorial starter collection so the archive feels immediately rich and usable without overwriting user edits.
2. **Instant Internet Recipe Download via Search Bar**:
   - Direct search bar experience: type a dish, craving, or ingredient and trigger instant internet recipe search/download when requested (or paste a direct recipe URL).
   - Fetch real structured recipes (title, description, ingredients with quantities/units, step-by-step instructions, prep/cook times, servings, cuisine, tags, photo, and source attribution) and save them into any collection with one click.
3. **Camera Mode — Cabinet / Shelf Scanner**:
   - Live browser camera viewfinder (`getUserMedia` with rear/environment camera preference and mobile capture fallback) PLUS photo upload and a one-click sample pantry cabinet photo for instant desktop testing.
   - AI vision analyzes the cabinet/shelf photo to list every visible ingredient (user can add/remove/tweak detected ingredients).
   - Immediately suggests cookable recipes based on what is on the shelf, clearly breaking down **What You Have** vs. **What's Missing** and a match percentage, with full ingredients/steps and one-click saving to any collection.
4. **Custom Recipe Entry**:
   - Dedicated form to enter, edit, and delete your own recipes with title, subtitle/story, photo upload (saved to managed storage), prep/cook time, servings, difficulty, cuisine, collections, structured ingredients (amount, unit, item, note), and ordered step-by-step directions.
5. **Clean Recipe Reading & Cook Mode**:
   - Distraction-free recipe detail view with interactive ingredient checkoffs, live serving-size scaling, collection management, and a full-screen step-by-step Cook Mode.

## Platform & Delivery Constraints
- Built as a Manus-managed Local First web application (`web-db-user`, MySQL database, server backend, Manus Object Storage, Manus Built-in LLM).
- Serve `/manus-routes.json` listing all application routes.
- Include project branding logo metadata in `app.config.ts`.
- Verify database migrations/writes in an isolated test environment (never mutating shared database with throwaway test data), run TypeScript checks and automated Vitest tests.
- Export a concise build summary file to Google Drive upon completion per user preference.
