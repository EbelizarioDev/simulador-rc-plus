ALTER TABLE pilots ADD COLUMN aircraft TEXT NOT NULL DEFAULT 'ranger-v2-1220';
--> statement-breakpoint
ALTER TABLE pilots ADD COLUMN lost INTEGER NOT NULL DEFAULT 0;
