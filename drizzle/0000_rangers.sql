CREATE TABLE pilots (
  token TEXT PRIMARY KEY NOT NULL,
  room TEXT NOT NULL,
  title TEXT NOT NULL,
  field TEXT NOT NULL,
  listed INTEGER NOT NULL,
  name TEXT NOT NULL,
  color INTEGER NOT NULL CHECK(color BETWEEN 0 AND 7),
  seat INTEGER NOT NULL CHECK(seat BETWEEN 1 AND 8),
  pose TEXT,
  previous TEXT,
  before INTEGER,
  hit TEXT,
  radio INTEGER,
  sent INTEGER,
  seen INTEGER NOT NULL,
  UNIQUE(room, color),
  UNIQUE(room, seat)
);
--> statement-breakpoint
CREATE INDEX pilots_seen ON pilots(seen);
