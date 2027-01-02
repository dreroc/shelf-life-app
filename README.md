# SHELF LIFE

Independent SHELF LIFE app: web recipe import, cabinet scanning, cooking mode, plus Capacitor iOS and Android shells.

The original Manus export is the first commit on `main`. This branch removes Manus hosting, storage, LLM, and OAuth so the app can run on Postgres, an OpenAI-compatible vision API, and Vercel.

## What replaced Manus

| Manus dependency | Replacement |
| --- | --- |
| Managed MySQL | Postgres via `DATABASE_URL`, falling back to `POSTGRES_URL` (local Postgres or Neon on the Vercel Marketplace) |
| Forge object storage | Vercel Blob, S3-compatible storage, local `/uploads`, or inline data URLs |
| Built-in LLM / vision | OpenAI-compatible `LLM_BASE_URL` + key (`OPENAI_API_KEY` or `XAI_API_KEY`) |
| Manus OAuth | Per-device ID in v1, with `users.openId = device:<uuid>` as the account upgrade path |

Anonymous visitors no longer share one dataset. The browser or native app creates a UUID, stores it locally, and sends `x-device-id` on every API call. The server maps that ID to a private user row and seeds that device's own starter shelves.

## Local web app

Requirements: Node 22, pnpm 10.18, Postgres.

```bash
cp .env.example .env
# set DATABASE_URL, and optionally an LLM key
pnpm install
pnpm db:migrate
pnpm dev
```

Open `http://127.0.0.1:3000`. JSON-LD recipe import, TheMealDB, and DuckDuckGo search work without an LLM key. Cabinet scanning and some import/search fallbacks need `LLM_API_KEY`, `OPENAI_API_KEY`, or `XAI_API_KEY`.

Useful scripts:

- `pnpm build` / `pnpm start` — production web server
- `pnpm check` / `pnpm test` — types and tests
- `pnpm build:static` — client bundle for Capacitor
- `pnpm cap:sync` — rebuild the client and copy it into iOS/Android

## Environment variables

Every variable is listed in [`.env.example`](.env.example).

Required to persist data:

- `DATABASE_URL` or `POSTGRES_URL`

Required for cabinet vision and LLM fallbacks:

- `LLM_API_KEY` or `OPENAI_API_KEY` or `XAI_API_KEY`
- optional `LLM_BASE_URL`, `LLM_MODEL`, `LLM_VISION_MODEL`

Optional storage:

- `BLOB_READ_WRITE_TOKEN` for Vercel Blob
- `S3_BUCKET`, `S3_REGION`, `S3_PUBLIC_BASE_URL`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`

Hosting / native:

- `APP_ORIGIN`, `CORS_ORIGINS`
- `VITE_API_BASE_URL` for iOS/Android builds
- `PORT`, `HOST`, `DATABASE_SSL`, `POSTGRES_URL`

Images are compressed on device to about 1280 px JPEG and rejected above 3 MB so requests stay under Vercel's 4.5 MB body limit.

## Deploy the backend to Vercel

Do not deploy until you have a database URL. This repo does not create paid resources.

1. Create a Neon Postgres database from the Vercel Marketplace and copy its URL.
2. In Vercel team **G3min0r**, import `dreroc/shelf-life-app`.
3. Keep the existing Express/Vercel build command that bundles `vercel-app.ts` to `dist/vercel-entry.js`.
4. Add environment variables from `.env.example`. At minimum: `DATABASE_URL` or the Marketplace `POSTGRES_URL`. Add an LLM key before enabling scan/AI fallbacks.
5. Optional: add Vercel Blob and set `BLOB_READ_WRITE_TOKEN`.
6. Set `APP_ORIGIN` to the production URL, for example `https://shelf-life-app.vercel.app`.
7. After the database exists, run migrations: `DATABASE_URL=... pnpm db:migrate` (or `POSTGRES_URL=... pnpm db:migrate`).
8. Confirm `GET /api/health` returns `"status":"ok"`.

Hobby plans are for non-commercial use. Request bodies are capped at 4.5 MB.

## Native apps

Bundle ID / application ID: `online.geminor.shelflife`  
Android target SDK: 36 (Capacitor 8)

```bash
# Point the bundled client at the hosted API
export VITE_API_BASE_URL=https://YOUR-VERCEL-APP.vercel.app
pnpm cap:sync
```

GitHub Actions:

- `CI` runs typecheck, tests, and the production build
- `Android` uploads `shelflife-android` (`shelflife-debug.apk`, `shelflife-release.aab`)
- `iOS` uploads `shelflife-ios` (`shelflife-ios-simulator.zip`)

Without signing secrets those jobs produce unsigned/debug artifacts. Store submission steps, signing secret names, and the Play closed-test checklist are in [`docs/STORE_SUBMISSION.md`](docs/STORE_SUBMISSION.md).

## Owner actions still required

- A Neon Postgres database URL from the Vercel Marketplace
- An OpenAI or xAI API key if cabinet scanning should work in production
- Vercel project env vars and a production deploy
- Apple Developer Program and Google Play Console accounts
- Signing secrets listed in `docs/STORE_SUBMISSION.md`
- Privacy policy URL (the app serves `/privacy` once deployed), screenshots, and store listing copy
