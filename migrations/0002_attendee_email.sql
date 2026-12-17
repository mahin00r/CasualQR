-- Optional email from the public form. Additive: the 1.1.0 app ignores this column
-- and its inserts keep working through the default.
ALTER TABLE attendees ADD COLUMN email TEXT NOT NULL DEFAULT '';
