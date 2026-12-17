-- A staff flag on one person, and a copy of every response an admin removes from an event.
-- Additive: earlier app versions ignore the new column and table.
ALTER TABLE attendees ADD COLUMN mark INTEGER NOT NULL DEFAULT 0 CHECK(mark IN (0,1));
CREATE TABLE IF NOT EXISTS removed (
 event_id TEXT NOT NULL,
 person_id INTEGER NOT NULL,
 name TEXT NOT NULL,
 kind TEXT NOT NULL,
 status TEXT NOT NULL,
 submitted_at TEXT NOT NULL,
 phone TEXT NOT NULL,
 item1 TEXT NOT NULL,
 item2 TEXT NOT NULL,
 item3 TEXT NOT NULL,
 flag TEXT NOT NULL,
 email TEXT NOT NULL,
 removed_by TEXT NOT NULL,
 removed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS removed_event ON removed(event_id);
