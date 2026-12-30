CREATE TABLE `app_meta` (
	`key` varchar(120) NOT NULL,
	`value` text NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_meta_key` PRIMARY KEY(`key`)
);
--> statement-breakpoint
CREATE TABLE `cabinet_scans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`imageUrl` text NOT NULL,
	`shelfSummary` text,
	`detectedIngredientsJson` text NOT NULL,
	`suggestedRecipesJson` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `cabinet_scans_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `collections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`name` varchar(120) NOT NULL,
	`slug` varchar(140) NOT NULL,
	`description` text,
	`accentColor` varchar(32) NOT NULL DEFAULT '#FF3B1F',
	`sortOrder` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `collections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `recipe_collections` (
	`id` int AUTO_INCREMENT NOT NULL,
	`recipeId` int NOT NULL,
	`collectionId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `recipe_collections_id` PRIMARY KEY(`id`),
	CONSTRAINT `recipe_collection_unique` UNIQUE(`recipeId`,`collectionId`)
);
--> statement-breakpoint
CREATE TABLE `recipes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`title` varchar(240) NOT NULL,
	`subtitle` varchar(320),
	`description` text,
	`imageUrl` text,
	`sourceType` enum('manual','web_search','url_import','cabinet_scan') NOT NULL DEFAULT 'manual',
	`sourceUrl` text,
	`sourceName` varchar(160),
	`prepMinutes` int NOT NULL DEFAULT 10,
	`cookMinutes` int NOT NULL DEFAULT 20,
	`servings` int NOT NULL DEFAULT 2,
	`difficulty` enum('Easy','Medium','Chef') NOT NULL DEFAULT 'Easy',
	`cuisine` varchar(80),
	`tagsJson` text NOT NULL,
	`ingredientsJson` text NOT NULL,
	`stepsJson` text NOT NULL,
	`notes` text,
	`isFavorite` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `recipes_id` PRIMARY KEY(`id`)
);
