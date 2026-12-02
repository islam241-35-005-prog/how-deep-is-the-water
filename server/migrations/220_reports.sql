-- Owner: Member 1 (intake module). Member 1 is the ONLY writer of this table; other modules
-- change reports through services.reports (docs/CONTRACTS.md).
-- location_id refers to locations(id) owned by Member 2 (not a DB foreign key, see 210_volunteers.sql).
CREATE TABLE reports (
  id                  INTEGER PRIMARY KEY,
  volunteer_id        INTEGER NOT NULL REFERENCES volunteers(id),
  raw_text            TEXT NOT NULL,
  location_text       TEXT,
  lat                 REAL CHECK (lat IS NULL OR (lat BETWEEN -90 AND 90)),
  lng                 REAL CHECK (lng IS NULL OR (lng BETWEEN -180 AND 180)),
  observed_at         TEXT NOT NULL,
  submitted_at        TEXT NOT NULL,
  depth_cm            REAL,
  depth_min_cm        REAL,
  depth_max_cm        REAL,
  severity            INTEGER CHECK (severity IS NULL OR severity BETWEEN 0 AND 5),
  passability         TEXT CHECK (passability IS NULL OR passability IN ('passable', 'difficult', 'impassable')),
  is_closed           INTEGER NOT NULL DEFAULT 0 CHECK (is_closed IN (0, 1)),
  parse_confidence    REAL,
  parse_rule          TEXT,
  parse_status        TEXT NOT NULL CHECK (parse_status IN ('parsed', 'needs_review', 'manual')),
  location_id         INTEGER,
  location_confidence REAL,
  location_status     TEXT NOT NULL DEFAULT 'unresolved'
                      CHECK (location_status IN ('resolved', 'ambiguous', 'unresolved', 'manual')),
  corrected_by        INTEGER REFERENCES coordinators(id),
  deleted_at          TEXT
);
CREATE INDEX idx_reports_location_time ON reports(location_id, observed_at);
CREATE INDEX idx_reports_volunteer_time ON reports(volunteer_id, observed_at);
CREATE INDEX idx_reports_parse_status ON reports(parse_status);
CREATE INDEX idx_reports_location_status ON reports(location_status);
