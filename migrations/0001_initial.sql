-- One active event. Previous events can be kept for reporting.
CREATE TABLE IF NOT EXISTS events (
 id TEXT PRIMARY KEY,
 active INTEGER NOT NULL CHECK(active IN (0,1)),
 config TEXT NOT NULL CHECK(json_valid(config)),
 qr TEXT UNIQUE NOT NULL,
 report_hash TEXT UNIQUE,
 write_tag TEXT,
 created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS one_current ON events(active) WHERE active=1;
CREATE TABLE IF NOT EXISTS attendees (
 event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 person_id INTEGER NOT NULL,
 name TEXT NOT NULL,
 registered_phone TEXT NOT NULL DEFAULT '',
 kind TEXT NOT NULL CHECK(kind IN ('Participant','Guest','Unlisted')),
 status TEXT NOT NULL DEFAULT '' CHECK(status IN ('','Present','Review')),
 submitted_at TEXT NOT NULL DEFAULT '',
 phone TEXT NOT NULL DEFAULT '',
 item1 TEXT NOT NULL DEFAULT '',
 item2 TEXT NOT NULL DEFAULT '',
 item3 TEXT NOT NULL DEFAULT '',
 flag TEXT NOT NULL DEFAULT '',
 approved_by TEXT,
 approved_at TEXT,
 PRIMARY KEY (event_id, person_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS once_per_phone ON attendees(event_id,phone) WHERE phone<>'';
CREATE TABLE IF NOT EXISTS sessions (
 hash TEXT PRIMARY KEY, slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 3),
 fingerprint TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS attempts (
 bucket TEXT PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempt_expiry ON attempts(expires);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
