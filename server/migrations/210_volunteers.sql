-- Owner: Member 1 (volunteers module).
-- home_area_id refers to areas(id) owned by Member 2. Cross-module references are NOT enforced
-- with a DB foreign key (docs/CONTRACTS.md, "Cross-module references"); the volunteers service
-- validates them through services.locations when that service is available.
CREATE TABLE volunteers (
  id           INTEGER PRIMARY KEY,
  name         TEXT NOT NULL,
  phone        TEXT,
  home_area_id INTEGER,
  report_token TEXT NOT NULL UNIQUE,
  active       INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_volunteers_area ON volunteers(home_area_id);
