CREATE TABLE IF NOT EXISTS races (
  room TEXT PRIMARY KEY NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('idle','countdown','racing','finished')),
  start_at INTEGER NOT NULL,
  laps INTEGER NOT NULL CHECK(laps >= 1),
  results TEXT NOT NULL,
  updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS races_updated ON races(updated);
