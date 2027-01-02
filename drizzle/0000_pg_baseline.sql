CREATE TYPE "public"."recipe_difficulty" AS ENUM('Easy', 'Medium', 'Chef');--> statement-breakpoint
CREATE TYPE "public"."recipe_source_type" AS ENUM('manual', 'web_search', 'url_import', 'cabinet_scan');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('user', 'admin');--> statement-breakpoint
CREATE TABLE "app_meta" (
	"key" varchar(120) PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cabinet_scans" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" integer,
	"imageUrl" text NOT NULL,
	"shelfSummary" text,
	"detectedIngredientsJson" jsonb NOT NULL,
	"suggestedRecipesJson" jsonb NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collections" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" integer,
	"name" varchar(120) NOT NULL,
	"slug" varchar(140) NOT NULL,
	"description" text,
	"accentColor" varchar(32) DEFAULT '#FF3B1F' NOT NULL,
	"sortOrder" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_collections" (
	"id" serial PRIMARY KEY NOT NULL,
	"recipeId" integer NOT NULL,
	"collectionId" integer NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" serial PRIMARY KEY NOT NULL,
	"userId" integer,
	"title" varchar(240) NOT NULL,
	"subtitle" varchar(320),
	"description" text,
	"imageUrl" text,
	"sourceType" "recipe_source_type" DEFAULT 'manual' NOT NULL,
	"sourceUrl" text,
	"sourceName" varchar(160),
	"prepMinutes" integer DEFAULT 10 NOT NULL,
	"cookMinutes" integer DEFAULT 20 NOT NULL,
	"servings" integer DEFAULT 2 NOT NULL,
	"difficulty" "recipe_difficulty" DEFAULT 'Easy' NOT NULL,
	"cuisine" varchar(80),
	"tagsJson" jsonb NOT NULL,
	"ingredientsJson" jsonb NOT NULL,
	"stepsJson" jsonb NOT NULL,
	"notes" text,
	"isFavorite" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"openId" varchar(64) NOT NULL,
	"name" text,
	"email" varchar(320),
	"loginMethod" varchar(64),
	"teamRole" varchar(64),
	"role" "user_role" DEFAULT 'user' NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL,
	"updatedAt" timestamp with time zone DEFAULT now() NOT NULL,
	"lastSignedIn" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_openId_unique" UNIQUE("openId")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "recipe_collection_unique" ON "recipe_collections" USING btree ("recipeId","collectionId");