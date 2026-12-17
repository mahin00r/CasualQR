-- Staff corrections to the quantity to order for one menu option, for example two spare
-- cups. The saved responses are never changed. Additive: earlier app versions ignore this table.
CREATE TABLE IF NOT EXISTS adjustments (
 event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 item INTEGER NOT NULL CHECK(item BETWEEN 0 AND 2),
 choice INTEGER NOT NULL CHECK(choice BETWEEN 0 AND 7),
 delta INTEGER NOT NULL CHECK(delta BETWEEN -999 AND 999),
 changed_by TEXT,
 changed_at TEXT,
 PRIMARY KEY (event_id, item, choice)
);
