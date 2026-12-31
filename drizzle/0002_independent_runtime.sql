ALTER TABLE `recipes` MODIFY `imageUrl` mediumtext;
--> statement-breakpoint
ALTER TABLE `cabinet_scans` MODIFY `imageUrl` mediumtext NOT NULL;
