CREATE TABLE requests (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, visitor TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL, fields TEXT NOT NULL, last_try INTEGER NOT NULL, tries INTEGER NOT NULL, sent_at INTEGER);
CREATE INDEX requests_created ON requests (created_at);
CREATE TABLE settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);
