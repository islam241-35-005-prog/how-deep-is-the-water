# How Deep Is the Water? — Feature-Based Work Breakdown (3 Members)

> Team contract for building the system. Work is split into **vertical slices**: each member owns a set of features from UI to database to algorithm. Nobody is "the frontend person" or "the AI person".

---

## 1. Project Overview and Core Objectives

### 1.1 Problem in one paragraph
Shahana coordinates about 40 volunteers across several neighborhoods during the monsoon. Volunteers send free-text flood reports ("knee deep near the school", "rickshaw can still pass but barely", "about 1.5 feet in front of the mosque"). The reports use different words and units, mention the same places in different ways, go out of date as water rises and falls, and sometimes disagree with each other. Shahana needs **one dashboard that shows which roads are passable right now and which areas are worst**.

### 1.2 Core objectives
| # | Objective | What "done" means |
|---|-----------|-------------------|
| O1 | **No strict format for volunteers** | A volunteer types one free-text sentence on a phone. The system works out the depth. |
| O2 | **Normalize words and units** | Body parts (ankle, knee, waist), vehicles (rickshaw, car), units (ft, inch, cm, m) and closure phrases all map to one **depth in cm** and one **severity level from 0 to 5**. |
| O3 | **Resolve places** | "near the school", "in front of the mosque" and "Road 10" are matched to known locations, and duplicates are grouped by road. |
| O4 | **Freshness** | Older reports count for less (time decay). Stale data is clearly marked. |
| O5 | **Conflict handling** | Disagreeing reports are merged into one best estimate with a confidence value. Real disagreement is flagged. |
| O6 | **One coordinator dashboard** | A ranked list and a map of the worst areas and roads, refreshed automatically, with the reasons behind each status. |

### 1.3 Proposed architecture and technology stack

**Modular monolith**: one backend and one frontend, split internally into four feature modules with explicit service contracts. This suits a university project: one deployment, no microservice overhead, but clear ownership.

| Layer | Choice | Why |
|-------|--------|-----|
| Frontend | **React 18 + Vite**, React Router, **react-leaflet** (OpenStreetMap), Recharts | Free maps, fast dev server, simple |
| Backend | **Node.js 20 + Express** | One language across the stack, easy for students |
| Database | **SQLite** via `better-sqlite3`, plain SQL migration files | No database server to install; each member owns their own migration files |
| NLP / algorithms | **Rule-based NLP** (lexicon + regex + fuzzy string matching with `fastest-levenshtein`), statistical fusion (exponential decay, weighted median) | Explainable, testable, needs no training data or paid API. An optional LLM fallback is a stretch goal. |
| Validation | `zod` schemas, shared between request validation and contracts | One source of truth |
| Testing | **Vitest** (unit), **Supertest** (API), **React Testing Library** (components), **Playwright** (end-to-end) | All run with `npm test` |
| Quality | ESLint + Prettier, GitHub Actions CI | PRs are blocked if tests fail |
| Monorepo | npm workspaces: `server/`, `client/` | One `npm install` at the root |

**Rules that keep merge conflicts rare:**
1. **Backend modules register themselves.** `server/src/app.js` loads every `server/src/modules/*/index.js` automatically, so no one edits `app.js` to add routes.
2. **Frontend features register themselves.** `client/src/App.jsx` uses `import.meta.glob('./features/*/index.jsx')` to collect each feature's routes and nav items, so no one edits `App.jsx`.
3. **Each member has a migration number range**, so migration files never collide.
4. **Modules talk only through a service registry and an event bus**, never by importing each other's internal files.

```
                 ┌────────────────────────── client (React) ───────────────────────────┐
                 │ features/intake + volunteers (M1) │ features/locations (M2) │ features/dashboard (M3) │
                 └───────────────┬───────────────────┴────────────┬────────────┴────────────┬────────────┘
                                 │  REST /api/...                 │                         │
┌────────────────────────────────┴────────── server (Express) ────┴─────────────────────────┴───────────┐
│  modules/intake + volunteers (M1) ──services.locations.resolve()──► modules/locations (M2)            │
│        │  emits report.created / report.updated / report.relinked                                     │
│        ▼                                                                                             │
│  shared/eventBus ───────────────────────────────────────────────► modules/status (M3)                │
│                                       services.reports.getRecentForLocations() ◄────────┘            │
│  shared/db (SQLite), shared/serviceRegistry, shared/severity (contract constants)  ← M1 owns          │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### 1.4 Data flow for one report
1. A volunteer opens their personal link `/r/<token>` and types *"About 1.5 feet in front of the mosque"*. **(M1)**
2. **The depth parser** returns `{ depthCm: 46, severity: 3, passability: "difficult", confidence: 0.95 }`. **(M1)**
3. The intake service calls `services.locations.resolve(text, { areaHint: volunteer.homeAreaId, lat, lng })`, which returns `{ locationId: 17, status: "resolved", confidence: 0.88 }`. **(M2)**
4. The report is saved, and the `report.created` event is emitted. **(M1)**
5. **The status fusion module** recomputes location 17: it applies decay, weights and conflict detection, updates `location_status`, and raises an alert if needed. **(M3)**
6. **The dashboard** polls `/api/status/...` and re-ranks the worst areas. **(M3)**

---

## 2. Functional Requirements

| ID | Requirement | Owner |
|----|-------------|-------|
| **FR-01** | A volunteer submits a free-text report from a mobile-friendly form without logging in (personal link token). Optional fields: separate location text, GPS position from the browser, and observed time (defaults to now). | M1 |
| **FR-02** | The system extracts a numeric depth from explicit measurements in any unit (ft, feet, foot, `'`, inch, in, `"`, cm, m, metre), including decimals, fractions ("1 and a half feet"), ranges ("1–2 ft") and hedges ("about", "almost", "more than"). | M1 |
| **FR-03** | The system maps body-reference phrases (toe, ankle, shin, knee, thigh, waist, chest, neck) to depth ranges, including Bangla/Banglish terms (*hantu pani*, *komor pani*). | M1 |
| **FR-04** | The system maps passability phrases (rickshaw passes, rickshaw barely, cars can't pass, only boats, road closed, too deep, dry, no water) to depth ranges and a passability state. | M1 |
| **FR-05** | Every parsed report gets a **severity (0–5)**, a **passability** (`passable` / `difficult` / `impassable`), a **parse confidence (0–1)** and the rule that matched (for explainability). | M1 |
| **FR-06** | A live "we understood: Knee deep ≈ 45 cm, Severity 3" preview appears while the volunteer types. | M1 |
| **FR-07** | Reports the parser cannot understand go to a **parse review queue**, where the coordinator sets the depth or severity by hand. | M1 |
| **FR-08** | Volunteer management: the coordinator adds, edits or deactivates volunteers, assigns a home area, and generates or regenerates personal report links. | M1 |
| **FR-09** | Coordinator authentication (login, session via JWT). Report links work only for active volunteers. | M1 |
| **FR-10** | Report listing and search for the coordinator, filtered by volunteer, location, time range and parse status. Spam reports can be soft-deleted. | M1 |
| **FR-11** | Area and location gazetteer: CRUD for areas (neighborhoods/wards) and locations (roads, landmarks, junctions) with coordinates. Landmarks link to a parent road. | M2 |
| **FR-12** | Alias management: each location has several aliases ("the school", "primary school", "Road 10", "rd 10"). | M2 |
| **FR-13** | Location extraction from free text: find location phrases ("near the X", "in front of the X", "at X", "X road") in the report text or the location field. | M2 |
| **FR-14** | Location resolution: normalized and fuzzy alias matching (typos, spelling variants), area-hint disambiguation (which "school" for this volunteer's area) and GPS-proximity matching. Returns `resolved` / `ambiguous` / `unresolved` with a list of candidates. | M2 |
| **FR-15** | Same-road grouping: reports about a landmark roll up to its parent road, and GPS reports within a radius snap to the nearest known location, so duplicates are merged. | M2 |
| **FR-16** | Unresolved-location queue: the coordinator links ambiguous or unresolved reports to a location, and can choose "remember this phrase" (alias learning). | M2 |
| **FR-17** | A reusable map component (`LocationMap`) and an autocomplete `LocationPicker` used by the other features. | M2 |
| **FR-18** | Locations can be merged when duplicates are created, and their reports move to the remaining location. | M2 |
| **FR-19** | Time decay: each report's weight drops with age (configurable half-life). Reports older than a stale threshold are excluded, and locations with only stale data show **"stale / unknown"**. | M3 |
| **FR-20** | Conflict resolution: combine all fresh reports for a location into one estimate (weighted median of depth), weighted by recency, parse confidence, location confidence and volunteer reliability. | M3 |
| **FR-21** | Conflict detection: flag a location when fresh reports disagree beyond a threshold (for example, a severity spread of 2 or more with strong weights on both sides). | M3 |
| **FR-22** | Trend detection per location: `rising` / `falling` / `steady`, plus a rapid-rise alert. | M3 |
| **FR-23** | Volunteer reliability score: learned from how often a volunteer agrees with the consensus, and used as a fusion weight. | M3 |
| **FR-24** | **Coordinator dashboard**: ranked "worst areas now" list, colored status map, severity summary counters, stale counters, open conflicts, auto-refresh every 30 s. | M3 |
| **FR-25** | Location detail view: current estimate, confidence, contributing reports with their weights ("why this status"), and a history chart. | M3 |
| **FR-26** | Alerts panel (conflicts, rapid rise, newly impassable) with acknowledgement. | M3 |
| **FR-27** | Fusion settings page: half-life, stale threshold, conflict threshold. | M3 |
| **FR-28** | Scenario simulator / demo seed: replays a realistic monsoon evening of reports, used for demos and end-to-end tests. | M3 |
| **NFR-01** | The volunteer form works on a low-end phone over a slow connection (one small page, under 200 KB of JavaScript for that route). | M1 |
| **NFR-02** | Dashboard data is less than 60 s old. Report-to-dashboard latency is under 2 s. | M3 |
| **NFR-03** | Every module has at least 80% unit-test coverage on its core logic, and CI must pass before a merge. | All |
| **NFR-04** | Explainability: every status can be traced back to the reports and rules that produced it. | M1 + M3 |

Every requirement has exactly one owner, and every listed challenge is covered:

| Challenge | Covered by |
|-----------|-----------|
| Different words and units | FR-02 to FR-05 |
| Same road or area | FR-13 to FR-15, FR-18 |
| Old reports become unreliable | FR-19, FR-22 |
| Conflicting reports | FR-20, FR-21, FR-23 |
| No strict format | FR-01, FR-06, FR-07, FR-16 |
| One dashboard of the worst areas | FR-24 to FR-26 |

---

## 3. The Three Feature-Based Assignments (Summary)

| | **Member 1 (you)** | **Member 2** | **Member 3** |
|---|---|---|---|
| **Feature slice** | **Report Intake & Depth Understanding**: how a volunteer's sentence becomes a structured, trustworthy measurement | **Places & Location Intelligence**: where a report is about, and making sure the same road is treated as one place | **Live Flood Status & Coordinator Dashboard**: what is true right now, and showing Shahana the worst places |
| FRs | FR-01 to FR-10 | FR-11 to FR-18 | FR-19 to FR-28 |
| Main algorithm | Depth/unit/phrase NLP parser with confidence scoring | Location phrase extraction + fuzzy and geo resolution + road grouping + alias learning | Time-decay fusion, weighted-median conflict resolution, trend detection, reliability learning, ranking |
| Main screens | Volunteer report form with live preview, my reports, all reports, parse review queue, volunteers, login | Areas, locations and aliases editor, location map, unresolved-location queue, LocationPicker | Dashboard (ranking, map, counters), location detail, alerts, settings, simulator |
| Database tables | `volunteers`, `coordinators`, `reports` | `areas`, `locations`, `location_aliases`, `resolution_log` | `location_status`, `status_history`, `volunteer_reliability`, `alerts`, `fusion_settings` |
| Extra (not counted as development) | GitHub repository, scaffold, CI, PR coordination | — | — |

**Workload balance (estimated effort):**

| Work type | M1 | M2 | M3 |
|-----------|----|----|----|
| Algorithm / NLP | Depth parser (≈ 22 h) | Extraction + fuzzy/geo resolver + grouping (≈ 22 h) | Fusion + conflict + trend + reliability + ranking (≈ 22 h) |
| Backend API + DB | ≈ 14 h | ≈ 14 h | ≈ 14 h |
| Frontend | 6 screens (≈ 18 h) | 4 screens + 2 reusable components (≈ 18 h) | 4 screens + simulator (≈ 18 h) |
| Tests | ≈ 12 h | ≈ 12 h | ≈ 12 h |
| **Feature total** | **≈ 66 h** | **≈ 66 h** | **≈ 66 h** |
| Repo / CI / scaffold | +8 h (extra) | — | — |

---

## 4. Detailed Responsibilities

### 4.1 Member 1 (you): Report Intake & Depth Understanding
You own everything from the moment a volunteer types a sentence until a validated, structured report is stored and announced to the rest of the system.

1. **Volunteer report form** (mobile-first, no login, bilingual labels EN/BN), with a live parse preview and confirmation screen.
2. **Depth NLP parser**, the core algorithm of your slice (see 5.1.4).
3. **Report storage and lifecycle**: create, list, filter, soft-delete, manual correction, and emitting events.
4. **Parse review queue** for sentences the parser could not understand.
5. **Volunteer identity**: volunteer CRUD, home area, personal link tokens, coordinator login (JWT).
6. **Shared foundation** (also counted under GitHub duties): `shared/` folder (db, event bus, service registry, severity scale), API client, layout, nav, `SeverityBadge`.
7. **Your tests**: parser tests with at least 60 phrase cases, API tests, form component tests, and the "submit report" end-to-end test.

### 4.2 Member 2: Places & Location Intelligence
You own the system's knowledge of *places* and the job of working out which place a report is about.

1. **Gazetteer**: areas, locations (road / landmark / junction), parent-road links, coordinates.
2. **Alias management** UI and API.
3. **Location extraction + resolution algorithm** (see 5.2.4), exposed as `services.locations.resolve()`.
4. **Same-road grouping and location merge.**
5. **Unresolved-location queue**, with alias learning.
6. **Reusable `LocationMap` and `LocationPicker` components** (used by M1's form and M3's dashboard).
7. **Seed data** for a realistic neighborhood (3–4 areas, around 30 locations, around 100 aliases).
8. **Your tests**: resolver tests with at least 50 phrase cases, API tests, component tests, and the "link unresolved report" end-to-end test.

### 4.3 Member 3: Live Flood Status & Coordinator Dashboard
You own the answer to *"what is the situation right now?"* and the screen Shahana uses.

1. **Fusion engine**: decay, weighting, weighted median, confidence (see 5.3.4).
2. **Conflict detection, trend detection and alerts.**
3. **Volunteer reliability learning.**
4. **Ranking of worst locations and areas.**
5. **Dashboard, location detail, alerts and settings screens.**
6. **Periodic recompute job** (status changes as reports age, even with no new reports).
7. **Scenario simulator / demo seed.**
8. **Your tests**: fusion tests with a fixed clock, API tests, dashboard component tests, and the "conflicting reports → dashboard" end-to-end test.

---

## 5. Frontend, Backend, Database and Algorithm Responsibilities per Member

### 5.1 Member 1: Report Intake & Depth Understanding

#### 5.1.1 Frontend (`client/src/features/intake/`, `client/src/features/volunteers/`)
| Route | Page / component | Notes |
|-------|------------------|-------|
| `/r/:token` | `SubmitReportPage` → `ReportForm`, `ParsePreview`, `SubmitSuccess` | Large textarea, optional location text (uses M2's `LocationPicker`), "Use my GPS" button, Bangla/English toggle. Calls `POST /api/parse/preview`, debounced 400 ms. |
| `/r/:token/mine` | `MyReportsPage` | The volunteer's last 20 reports and how each was understood. |
| `/reports` | `ReportsPage` → `ReportsTable`, `ReportFilters` | Coordinator view. Filter by volunteer, location, time and parse status. Soft-delete. |
| `/review/parsing` | `ParseReviewPage` → `ManualDepthDialog` | Queue of `needs_review` reports. Set depth/severity by hand. |
| `/volunteers` | `VolunteersPage` → `VolunteerForm`, `ReportLinkDialog` (copy link / QR code) | CRUD, home area chosen from M2's areas list. |
| `/login` | `LoginPage` | Coordinator login. |
| shared | `Layout`, `NavBar` (built from the feature registry), `SeverityBadge`, `Toast`, `api/client.js`, `auth/AuthContext.jsx` | Foundation used by everyone. |

#### 5.1.2 Backend API (`server/src/modules/intake/`, `server/src/modules/volunteers/`)
| Method & path | Auth | Purpose |
|---------------|------|---------|
| `POST /api/reports` | volunteer token (header `X-Report-Token`) | Create a report: parse it, resolve its location (M2), save it, emit `report.created`. |
| `POST /api/parse/preview` | volunteer token | Returns a `ParsedDepth` without saving. |
| `GET /api/reports` | coordinator | List with filters `volunteerId, locationId, parseStatus, from, to, page`. |
| `GET /api/reports/mine` | volunteer token | The volunteer's own reports. |
| `GET /api/reports/:id` | coordinator | Detail, including the parse explanation. |
| `PATCH /api/reports/:id/depth` | coordinator | Manual depth/severity (sets `parse_status = 'manual'`). Emits `report.updated`. |
| `DELETE /api/reports/:id` | coordinator | Soft delete. Emits `report.deleted`. |
| `GET /api/review/parsing` | coordinator | `needs_review` queue. |
| `POST /api/auth/login`, `GET /api/auth/me` | — / coordinator | JWT login. |
| `GET/POST/PATCH /api/volunteers`, `POST /api/volunteers/:id/link` | coordinator | Volunteer CRUD and link regeneration. |

**Internal services M1 registers** (`services.reports`, `services.volunteers`):
```js
services.reports.getRecentForLocations(locationIds, sinceIso) // → Report[] (used by M3)
services.reports.listUnresolved({ page })                        // → Report[] (used by M2 queue)
services.reports.relinkLocation(reportId, locationId, byUserId)  // used by M2; emits report.relinked
services.reports.moveAllReports(fromLocationId, toLocationId)    // used by M2 merge; emits report.relinked per report
services.volunteers.get(volunteerId)                             // → { id, name, homeAreaId, active }
services.volunteers.list()                                       // used by M3 reliability page
```

#### 5.1.3 Database (migrations `server/migrations/2xx_*.sql`)
```sql
-- 200_coordinators.sql
CREATE TABLE coordinators (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- 210_volunteers.sql
CREATE TABLE volunteers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT,
  home_area_id INTEGER REFERENCES areas(id), report_token TEXT UNIQUE NOT NULL,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
-- 220_reports.sql
CREATE TABLE reports (
  id INTEGER PRIMARY KEY, volunteer_id INTEGER NOT NULL REFERENCES volunteers(id),
  raw_text TEXT NOT NULL, location_text TEXT, lat REAL, lng REAL,
  observed_at TEXT NOT NULL, submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  depth_cm REAL, depth_min_cm REAL, depth_max_cm REAL,
  severity INTEGER CHECK (severity BETWEEN 0 AND 5),
  passability TEXT CHECK (passability IN ('passable','difficult','impassable')),
  is_closed INTEGER NOT NULL DEFAULT 0,
  parse_confidence REAL, parse_rule TEXT,
  parse_status TEXT NOT NULL CHECK (parse_status IN ('parsed','needs_review','manual')),
  location_id INTEGER REFERENCES locations(id), location_confidence REAL,
  location_status TEXT CHECK (location_status IN ('resolved','ambiguous','unresolved','manual')),
  deleted_at TEXT);
CREATE INDEX idx_reports_location_time ON reports(location_id, observed_at);
```
M1 is the **only writer** of `reports`. Other modules change reports only by calling M1's services.

#### 5.1.4 Algorithm: Depth Parser (`server/src/modules/intake/parser/`)
Pipeline: `normalize → extractExplicitMeasure → matchBodyReference → matchPassabilityPhrase → combine → score`.

1. **`normalizer.js`**: lowercase, convert Bangla digits (১.৫ → 1.5), convert number words ("one and a half" → 1.5, "half" → 0.5), normalize unit symbols (`1.5'` → `1.5 ft`, `6"` → `6 in`), detect negation ("not even ankle", "no water").
2. **`units.js`**: regex `(\d+(\.\d+)?)\s*(-|to)?\s*(\d+(\.\d+)?)?\s*(ft|feet|foot|in|inch(es)?|cm|m|metre|meter)`. Converts to cm (1 ft = 30.48, 1 in = 2.54). Ranges become `[min, max]`. Hedge words widen or shift the range ("about" ±10%, "more than" sets only the minimum, "almost" ×0.95).
3. **`lexicon.js`**: data table (editable JSON):

   | Phrase(s) | Range (cm) | Point (cm) |
   |-----------|-----------|-----------|
   | dry, no water | 0–0 | 0 |
   | toe, ankle, *gorali* | 5–15 | 10 |
   | shin, calf | 15–35 | 25 |
   | knee, *hantu* | 40–55 | 45 |
   | thigh | 55–75 | 65 |
   | waist, *komor* | 85–105 | 95 |
   | chest, *buk* | 110–135 | 120 |
   | rickshaw can pass | 0–35 | 25 |
   | rickshaw barely / just about | 35–50 | 40 |
   | cars can't pass | ≥ 30 | 40 |
   | rickshaw can't pass, only boats | ≥ 60 | 70 |
   | road closed, too deep, impassable | ≥ 60, closed | null |
4. **`severity.js`** (shared contract, in `server/src/shared/severity.js`):

   | Severity | Depth | Label | Passability |
   |----------|-------|-------|-------------|
   | 0 | 0 | Dry | passable |
   | 1 | 1–15 cm | Ankle | passable |
   | 2 | 16–35 cm | Shin | passable (rickshaw OK) |
   | 3 | 36–55 cm | Knee | difficult |
   | 4 | 56–100 cm | Waist | impassable for vehicles |
   | 5 | > 100 cm or closed | Dangerous / closed | impassable |
5. **`depthParser.js`, combine and score**: an explicit measurement beats a body reference, which beats a vehicle phrase. If the signals disagree by more than one severity level, lower the confidence. Confidence = base by rule type (explicit 0.95, body 0.85, vehicle 0.7, closure 0.9) × hedge penalty × agreement factor. If nothing matches, or confidence < 0.4, set `parse_status = needs_review`.
6. **Stretch goal**: optional LLM fallback for `needs_review` reports behind an environment flag. Output is validated against the same `ParsedDepth` zod schema.

#### 5.1.5 Tests (`server/tests/intake/`, `server/tests/volunteers/`, `client/src/features/intake/__tests__/`)
- `depthParser.test.js`: at least 60 table-driven cases, including the 5 problem-statement sentences, units, ranges, Bangla digits, negations and nonsense input.
- `units.test.js`, `normalizer.test.js`.
- `reports.api.test.js` (Supertest): create, invalid token, inactive volunteer, manual override, events emitted (spy on the event bus), and calls to M2's resolver (use M2's fake).
- `ReportForm.test.jsx`: preview appears, submit success/error, GPS denied.
- `e2e/submit-report.spec.ts` (Playwright).

---

### 5.2 Member 2: Places & Location Intelligence

#### 5.2.1 Frontend (`client/src/features/locations/`)
| Route | Page / component | Notes |
|-------|------------------|-------|
| `/areas` | `AreasPage` → `AreaForm` | Neighborhoods/wards, center point, optional polygon drawn on the map. |
| `/locations` | `LocationsPage` → `LocationsTable`, `LocationForm`, map view | Roads, landmarks, junctions. Parent road selector. Click on the map to place. |
| `/locations/:id` | `LocationDetailPage` → `AliasManager`, `MergeDialog` | Add/remove aliases, merge duplicates. |
| `/review/locations` | `UnresolvedQueuePage` → `CandidateList`, "remember this phrase" checkbox | Ambiguous/unresolved reports with top-3 candidates and map preview. |
| exported | **`LocationMap`** (props: `markers[{id, lat, lng, color, label, onClick}]`, `areas`, `center`, `zoom`) | Used by M3's `StatusMap`. |
| exported | **`LocationPicker`** (autocomplete over `/api/locations/search`, returns `{locationId, name}` or free text) | Used by M1's `ReportForm`. |

#### 5.2.2 Backend API (`server/src/modules/locations/`)
| Method & path | Auth | Purpose |
|---------------|------|---------|
| `GET/POST/PATCH/DELETE /api/areas` | coordinator (GET is public) | Area CRUD. |
| `GET/POST/PATCH/DELETE /api/locations` | coordinator (GET is public) | Location CRUD, filter `areaId, type`. |
| `GET /api/locations/search?q=&areaId=` | public | Autocomplete (alias + name, fuzzy). |
| `POST/DELETE /api/locations/:id/aliases` | coordinator | Alias management. |
| `POST /api/locations/resolve` | coordinator | Debug/test endpoint: returns a `LocationResolution`. |
| `POST /api/locations/:id/merge` `{intoId}` | coordinator | Merge duplicates (calls `services.reports.moveAllReports`). |
| `GET /api/review/locations` | coordinator | Unresolved queue (calls `services.reports.listUnresolved`, then adds candidates). |
| `POST /api/review/locations/:reportId/link` `{locationId, rememberAlias}` | coordinator | Calls `services.reports.relinkLocation`. Optionally inserts an alias (source `learned`). |

**Internal services M2 registers** (`services.locations`):
```js
services.locations.resolve(text, { locationText, lat, lng, areaHint }) // → LocationResolution
services.locations.get(id)                // → Location (with areaId, parentId, lat, lng)
services.locations.getGroupId(id)         // → id of the parent road (same-road grouping)
services.locations.listByArea(areaId)
services.locations.listAreas()
```

#### 5.2.3 Database (migrations `server/migrations/1xx_*.sql`, which run first because the other modules reference them)
```sql
-- 100_areas.sql
CREATE TABLE areas (id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, ward TEXT,
  center_lat REAL, center_lng REAL, polygon_geojson TEXT);
-- 110_locations.sql
CREATE TABLE locations (id INTEGER PRIMARY KEY, area_id INTEGER NOT NULL REFERENCES areas(id),
  parent_id INTEGER REFERENCES locations(id),   -- landmark → road
  name TEXT NOT NULL, type TEXT NOT NULL CHECK (type IN ('road','landmark','junction')),
  lat REAL, lng REAL, merged_into_id INTEGER REFERENCES locations(id), active INTEGER DEFAULT 1);
-- 120_location_aliases.sql
CREATE TABLE location_aliases (id INTEGER PRIMARY KEY, location_id INTEGER NOT NULL REFERENCES locations(id),
  alias TEXT NOT NULL, normalized TEXT NOT NULL, source TEXT CHECK (source IN ('manual','learned','seed')),
  UNIQUE(location_id, normalized));
-- 130_resolution_log.sql
CREATE TABLE resolution_log (id INTEGER PRIMARY KEY, phrase TEXT, chosen_location_id INTEGER,
  method TEXT, score REAL, confirmed_by INTEGER, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
```

#### 5.2.4 Algorithm: Location Resolver (`server/src/modules/locations/resolver/`)
1. **`extractor.js`**: pull candidate phrases from `locationText` (if present) or `rawText`, using prepositional patterns (`near|in front of|beside|behind|at|on|opposite|next to|by` + noun phrase), road patterns (`(road|rd|lane|ln|goli)\s*#?\d+`, `<name> road`) and a landmark keyword list (school, mosque/*masjid*, market/*bazar*, hospital, bridge, *mor*). Strip filler words ("the", "my").
2. **`gazetteer.js`**: in-memory index of all aliases, normalized (lowercase, remove punctuation, "rd" → "road", *masjid* → mosque). Rebuilt when an alias or location changes.
3. **`fuzzy.js`**: score = max of (exact normalized match = 1.0; token-set similarity; `1 − levenshtein/len` for typos). Threshold 0.75.
4. **Disambiguation (`resolve.js`)**: candidate score = `0.6·textScore + 0.25·areaBonus` (in the volunteer's home area) `+ 0.15·geoScore` (if GPS is present: `exp(−distance/300 m)`). With no text match but GPS present, use the nearest location within 150 m. Status rules: `resolved` if top score ≥ 0.75 and the gap to the second candidate is ≥ 0.1; `ambiguous` if there are several above 0.6; otherwise `unresolved`.
5. **`grouping.js`**: `getGroupId(id)` follows `merged_into_id`, then `parent_id`, to a canonical road, so "near the school" and "Road 10" become one status row.
6. **Alias learning**: a coordinator link with "remember" inserts an alias with source `learned`. `resolution_log` keeps statistics for the report.

#### 5.2.5 Tests (`server/tests/locations/`, `client/src/features/locations/__tests__/`)
- `extractor.test.js` and `resolve.test.js`: at least 50 cases ("near the school", "in front of the mosque", "rd 10", typos "moskue", ambiguous "the school" with two areas, GPS-only, nothing).
- `grouping.test.js`, `merge.api.test.js`, `review.api.test.js` (uses M1's fake `services.reports`).
- `LocationPicker.test.jsx`, `UnresolvedQueuePage.test.jsx`.
- `e2e/link-unresolved.spec.ts`.

---

### 5.3 Member 3: Live Flood Status & Coordinator Dashboard

#### 5.3.1 Frontend (`client/src/features/dashboard/`)
| Route | Page / component | Notes |
|-------|------------------|-------|
| `/` | `DashboardPage` → `SummaryCards` (count per severity, stale, open conflicts), `WorstAreasList` (ranked, top 10), `StatusMap` (wraps M2's `LocationMap` with severity colors), `AlertsTicker` | Auto-refresh every 30 s, "last updated X s ago", filters (area, min severity, show stale). |
| `/status/:locationId` | `LocationStatusPage` → `StatusHeader`, `ContributingReportsTable` (each report's weight and why), `HistoryChart` (Recharts) | Explainability view. |
| `/alerts` | `AlertsPage` | Conflicts, rapid rise, newly impassable. Acknowledge button. |
| `/settings` | `FusionSettingsPage` | Half-life, stale threshold, conflict threshold, with a live preview of how the ranking changes. |
| `/simulator` (dev/demo only) | `SimulatorPage` | Start/stop a scenario replay at ×10 speed. |

#### 5.3.2 Backend API (`server/src/modules/status/`)
| Method & path | Auth | Purpose |
|---------------|------|---------|
| `GET /api/status/summary` | coordinator | Counts for the cards. |
| `GET /api/status/locations?areaId=&minSeverity=&includeStale=` | coordinator | `LocationStatus[]`. |
| `GET /api/status/locations/:id` | coordinator | Status + contributing reports with weights. |
| `GET /api/status/locations/:id/history?hours=12` | coordinator | Time series. |
| `GET /api/status/ranking?level=area|location&limit=10` | coordinator | Worst areas or locations. |
| `GET /api/alerts`, `POST /api/alerts/:id/ack` | coordinator | Alerts. |
| `GET/PUT /api/settings/fusion` | coordinator | Fusion parameters (validated ranges). |
| `GET /api/status/reliability` | coordinator | Reliability per volunteer. |
| `POST /api/simulator/start|stop` | coordinator, dev only | Scenario replay. |

**Event subscriptions:** `report.created`, `report.updated`, `report.relinked`, `report.deleted` → `recompute(groupId)`. A **periodic job** (every 5 min) recomputes all locations that have non-stale reports, so decay is applied as time passes.

**Internal services M3 registers** (`services.status`): `recompute(locationId)`, `getStatus(locationId)`. The intake form does not need these. They are used in end-to-end tests.

#### 5.3.3 Database (migrations `server/migrations/3xx_*.sql`)
```sql
-- 300_location_status.sql
CREATE TABLE location_status (location_id INTEGER PRIMARY KEY REFERENCES locations(id),
  est_depth_cm REAL, severity INTEGER, passability TEXT, confidence REAL,
  freshness TEXT CHECK (freshness IN ('fresh','aging','stale')),
  has_conflict INTEGER DEFAULT 0, trend TEXT CHECK (trend IN ('rising','falling','steady')),
  report_count INTEGER, last_report_at TEXT, computed_at TEXT NOT NULL);
-- 310_status_history.sql
CREATE TABLE status_history (id INTEGER PRIMARY KEY, location_id INTEGER, computed_at TEXT,
  est_depth_cm REAL, severity INTEGER, confidence REAL);
-- 320_volunteer_reliability.sql
CREATE TABLE volunteer_reliability (volunteer_id INTEGER PRIMARY KEY REFERENCES volunteers(id),
  alpha REAL DEFAULT 2, beta REAL DEFAULT 1, score REAL DEFAULT 0.67, updated_at TEXT);
-- 330_alerts.sql
CREATE TABLE alerts (id INTEGER PRIMARY KEY, location_id INTEGER, type TEXT CHECK (type IN
  ('conflict','rapid_rise','became_impassable')), message TEXT, created_at TEXT,
  acknowledged_by INTEGER, acknowledged_at TEXT);
-- 340_fusion_settings.sql
CREATE TABLE fusion_settings (key TEXT PRIMARY KEY, value REAL NOT NULL);
-- defaults: half_life_min=120, stale_after_min=360, conflict_severity_gap=2, conflict_min_weight=0.25
```

#### 5.3.4 Algorithm: Status Fusion (`server/src/modules/status/fusion/`)
For each location group `g` at time `now`:
1. **Collect** reports from `services.reports.getRecentForLocations(memberIdsOf(g), now − stale_after)`.
2. **`decay.js`**: `w_time = 0.5 ^ (age_min / half_life_min)`. Closed-road reports decay at half the speed, because roads do not reopen quickly.
3. **`weights.js`**: `w = w_time × parse_confidence × location_confidence × reliability(volunteer)`. Manual coordinator entries get `parse_confidence = 1`.
4. **`aggregate.js`**: **weighted median** of `depth_cm` (robust to one wild report). Closed reports count as depth = 100 + severity 5. Severity is derived from the median using the shared scale. Confidence = `1 − exp(−Σw)` × agreement factor (0.5 to 1, from the weighted spread).
5. **`conflict.js`**: conflict if there are reports with weight ≥ `conflict_min_weight` on both sides of a severity gap ≥ `conflict_severity_gap`. A conflict creates an alert (de-duplicated per location per hour).
6. **`trend.js`**: weighted linear regression of depth over the last 90 minutes. Slope > +10 cm/h means `rising`, < −10 cm/h means `falling`. A rise of 2 or more severity levels in 60 min creates a `rapid_rise` alert.
7. **Freshness**: newest report under half-life is `fresh`, under the stale threshold is `aging`, otherwise `stale` (severity shown as "unknown").
8. **`reliability.js`**: after each recompute, every contributing volunteer gets a Beta update: agree (within 1 severity level of the consensus) gives `alpha += w`, disagree gives `beta += w`. `score = alpha/(alpha+beta)`, clamped to [0.3, 1].
9. **`ranking.js`**: `locationScore = severity × confidence × freshnessFactor (1 / 0.7 / 0)`. `areaScore = max(locationScore) + 0.1 × count(locations with severity ≥ 3)`. Sort descending.

#### 5.3.5 Tests (`server/tests/status/`, `client/src/features/dashboard/__tests__/`)
- `decay.test.js`, `aggregate.test.js`, `conflict.test.js`, `trend.test.js`, `reliability.test.js`, `ranking.test.js`, all with an **injected clock** (`now` parameter) and fixed fixtures.
- `status.api.test.js`: emit a fake `report.created`, check that `location_status` updates (uses fakes of `services.reports` and `services.locations`).
- `DashboardPage.test.jsx`, `WorstAreasList.test.jsx` (sorting, stale badge).
- `e2e/dashboard-conflict.spec.ts`: 3 conflicting reports → conflict badge and alert.

---

## 6. Individual Folder / File Ownership

| Path | Owner | Others may… |
|------|-------|-------------|
| `/.github/**`, root `package.json`, `.eslintrc*`, `.prettierrc`, `.gitignore`, `README.md`, `docs/CONTRACTS.md` | **M1** | Propose changes via PR. Changes to `CONTRACTS.md` need approval from all three. |
| `server/src/app.js`, `server/src/index.js`, `server/src/shared/**` | **M1** | Not edit. Ask M1. |
| `server/src/modules/intake/**`, `server/src/modules/volunteers/**` | **M1** | Not edit. |
| `server/migrations/2xx_*.sql`, `server/seeds/20_*.js` | **M1** | — |
| `server/tests/intake/**`, `server/tests/volunteers/**` | **M1** | — |
| `client/src/main.jsx`, `client/src/App.jsx`, `client/src/api/**`, `client/src/auth/**`, `client/src/shared/**` | **M1** | Not edit. Ask M1. |
| `client/src/features/intake/**`, `client/src/features/volunteers/**` | **M1** | — |
| `e2e/submit-report.spec.ts` | **M1** | — |
| `server/src/modules/locations/**` | **M2** | Not edit. |
| `server/migrations/1xx_*.sql`, `server/seeds/10_*.js` | **M2** | — |
| `server/tests/locations/**` | **M2** | — |
| `client/src/features/locations/**` (including the exported `LocationMap`, `LocationPicker`) | **M2** | Import only. |
| `e2e/link-unresolved.spec.ts` | **M2** | — |
| `server/src/modules/status/**` | **M3** | Not edit. |
| `server/migrations/3xx_*.sql`, `server/seeds/30_*.js`, `server/scenarios/**` | **M3** | — |
| `server/tests/status/**`, `server/tests/integration/**` | **M3** | — |
| `client/src/features/dashboard/**` | **M3** | — |
| `e2e/dashboard-conflict.spec.ts`, `e2e/full-flow.spec.ts` | **M3** | — |

`.github/CODEOWNERS` enforces this. Each member is the required reviewer for their own paths.

---

## 7. Suggested Complete GitHub Repository Structure

```
how-deep-is-the-water/
├── .github/
│   ├── workflows/ci.yml                 # lint + unit + API tests + build on every PR      (M1)
│   ├── pull_request_template.md                                                           (M1)
│   └── CODEOWNERS                                                                         (M1)
├── docs/
│   ├── WORK_BREAKDOWN.md                # this file                                       (M1)
│   ├── CONTRACTS.md                     # shared types, events, services (all approve)    (M1)
│   ├── member-1-intake.md               # design notes, parser rules                      (M1)
│   ├── member-2-locations.md                                                              (M2)
│   └── member-3-status.md                                                                 (M3)
├── package.json                         # npm workspaces: ["server", "client"]            (M1)
├── .eslintrc.cjs  .prettierrc  .gitignore  .env.example  README.md                        (M1)
├── server/
│   ├── package.json                                                                       (M1)
│   ├── src/
│   │   ├── index.js                     # starts http server + cron jobs                  (M1)
│   │   ├── app.js                       # express app, auto-loads modules/*/index.js      (M1)
│   │   ├── shared/                                                                        (M1)
│   │   │   ├── db.js                    # better-sqlite3 + migration runner
│   │   │   ├── eventBus.js              # typed EventEmitter wrapper
│   │   │   ├── serviceRegistry.js       # services.register/get
│   │   │   ├── severity.js              # severity scale contract
│   │   │   ├── schemas.js               # zod: ParsedDepth, LocationResolution, LocationStatus
│   │   │   ├── auth.js                  # requireCoordinator / requireVolunteerToken middleware
│   │   │   └── errors.js  clock.js      # clock.now() injectable for tests
│   │   └── modules/
│   │       ├── intake/                                                                    (M1)
│   │       │   ├── index.js  routes.js  controller.js  service.js  repository.js  validation.js
│   │       │   ├── service.fake.js      # fake services.reports for M2/M3 tests
│   │       │   └── parser/ normalizer.js units.js lexicon.json depthParser.js
│   │       ├── volunteers/  index.js routes.js service.js repository.js                   (M1)
│   │       ├── locations/                                                                 (M2)
│   │       │   ├── index.js  routes.js  controller.js  service.js  repository.js  validation.js
│   │       │   ├── service.fake.js      # fake services.locations for M1/M3 tests
│   │       │   ├── grouping.js  merge.js
│   │       │   └── resolver/ extractor.js normalize.js gazetteer.js fuzzy.js resolve.js
│   │       └── status/                                                                    (M3)
│   │           ├── index.js  routes.js  controller.js  service.js  repository.js  jobs.js
│   │           ├── fusion/ decay.js weights.js aggregate.js conflict.js trend.js reliability.js
│   │           ├── ranking.js  alerts.js  settings.js
│   │           └── simulator/ simulator.js
│   ├── migrations/  100_areas.sql 110_locations.sql 120_location_aliases.sql 130_resolution_log.sql   (M2)
│   │                200_coordinators.sql 210_volunteers.sql 220_reports.sql                           (M1)
│   │                300_location_status.sql 310_status_history.sql 320_volunteer_reliability.sql
│   │                330_alerts.sql 340_fusion_settings.sql                                            (M3)
│   ├── seeds/       10_areas_locations.js (M2)  20_volunteers_coordinator.js (M1)  30_demo_reports.js (M3)
│   ├── scenarios/   monsoon_evening.json                                                  (M3)
│   └── tests/       intake/ volunteers/ (M1)   locations/ (M2)   status/ integration/ (M3)
├── client/
│   ├── package.json  vite.config.js  index.html                                           (M1)
│   └── src/
│       ├── main.jsx  App.jsx            # App collects features/*/index.jsx via import.meta.glob  (M1)
│       ├── api/client.js                # fetch wrapper, token handling                   (M1)
│       ├── auth/AuthContext.jsx  RequireAuth.jsx                                          (M1)
│       ├── shared/  Layout.jsx NavBar.jsx SeverityBadge.jsx Toast.jsx severity.js styles.css (M1)
│       └── features/
│           ├── intake/      index.jsx pages/ components/ __tests__/                       (M1)
│           ├── volunteers/  index.jsx pages/ components/ __tests__/                       (M1)
│           ├── locations/   index.jsx pages/ components/LocationMap.jsx components/LocationPicker.jsx __tests__/  (M2)
│           └── dashboard/   index.jsx pages/ components/ __tests__/                       (M3)
└── e2e/
    ├── playwright.config.ts                                                               (M1)
    ├── submit-report.spec.ts (M1)   link-unresolved.spec.ts (M2)
    └── dashboard-conflict.spec.ts  full-flow.spec.ts (M3)
```

**Feature registration contract (frontend)**: each `features/<x>/index.jsx` exports:
```js
export default {
  routes: [{ path: '/review/locations', element: <UnresolvedQueuePage/>, auth: 'coordinator' }],
  nav:    [{ label: 'Location review', path: '/review/locations', order: 40 }],
};
```

**Module registration contract (backend)**: each `modules/<x>/index.js` exports:
```js
module.exports = {
  name: 'locations',
  init({ db, eventBus, services, clock }) {          // called once at startup
    services.register('locations', require('./service')({ db, services, clock }));
  },
  routes: require('./routes'),                         // an express.Router mounted at /api
};
```

---

## 8. GitHub Setup Instructions (Member 1)

> Your local folder is already a git repository on `main`, with no commits yet.

**Step 1: Create the remote repository** (GitHub web UI or the `gh` CLI)
- Name: `how-deep-is-the-water`. Visibility: private (or public if your course requires it).
- Do **not** add a README, .gitignore or license on GitHub, because you will push your own.

**Step 2: Add collaborators**: Settings → Collaborators → invite Member 2 and Member 3 with **Write** access.

**Step 3: Push the scaffold** (Phase 0 deliverable, section 9.1).

**Step 4: Protect `main`**: Settings → Branches → Add rule for `main`:
- ✅ Require a pull request before merging, with 1 approval
- ✅ Require review from Code Owners
- ✅ Require status checks to pass (select the `ci` job after its first run)
- ✅ Require branches to be up to date before merging
- ✅ Do not allow force pushes or deletions

**Step 5: Merge strategy**: Settings → General → Pull Requests: enable **"Allow merge commits"** and disable squash. This keeps every member's individual commits in `main`'s history, which shows who contributed what.

**Step 6: Project board (optional but recommended)**: GitHub Projects with columns Backlog / In Progress / In Review / Done. Create one issue per FR, labeled `member-1`, `member-2` or `member-3`.

**Step 7: Labels**: `member-1`, `member-2`, `member-3`, `contract-change`, `bug`, `integration`.

---

## 9. Step-by-Step Git Commands

### 9.1 Member 1: Initial setup (Phase 0)
```bash
cd how-deep-is-the-water            # already `git init`-ed, branch main

# 1. Create the scaffold: root package.json (workspaces), server/ and client/ skeletons,
#    shared/*, empty module folders with index.js stubs for all 4 modules (each returns an empty router),
#    empty feature folders with index.jsx stubs, CI, CODEOWNERS, PR template, docs/CONTRACTS.md
npm install
npm test                            # must pass (even with only placeholder tests)

git add .
git commit -m "chore: initial monorepo scaffold (server, client, CI, contracts)"

# 2. Create the remote and push main
gh repo create how-deep-is-the-water --private --source=. --remote=origin --push
#   or, if created on the website:
#   git remote add origin https://github.com/<your-username>/how-deep-is-the-water.git
#   git push -u origin main

# 3. Create your feature branch
git checkout -b feature/member-1
git push -u origin feature/member-1
```

> The stub `index.js` / `index.jsx` files in `modules/locations`, `modules/status`, `features/locations` and `features/dashboard` are created by M1 only so the app runs on day 1. **Ownership passes to M2/M3 straight away.** M1 does not touch them again.

### 9.2 Members 2 and 3: First-time setup
```bash
git clone https://github.com/<owner>/how-deep-is-the-water.git
cd how-deep-is-the-water
npm install
npm run dev                         # server :3000, client :5173. Check that the scaffold runs.

git checkout -b feature/member-2    # Member 3 uses feature/member-3
git push -u origin feature/member-2
```

### 9.3 Daily loop (all three members)
```bash
# start of the day: get the latest integrated work
git checkout feature/member-X
git fetch origin
git merge origin/main               # resolve conflicts (there should be almost none in your own folders)
npm install                         # in case dependencies changed
npm test

# work, then commit small logical steps
git status
git add server/src/modules/locations/resolver/fuzzy.js server/tests/locations/fuzzy.test.js
git commit -m "feat(resolver): add levenshtein + token-set fuzzy scoring"

git push                            # push your branch (backup + visible progress)
```

### 9.4 Opening a pull request (at each milestone)
```bash
git fetch origin && git merge origin/main && npm test   # be up to date and green first
git push
gh pr create --base main --head feature/member-2 \
  --title "feat(locations): gazetteer CRUD + resolver v1" \
  --body-file .github/pull_request_template.md
# or use the "Compare & pull request" button on GitHub
```

### 9.5 Reviewing and merging
```bash
# reviewer (another member) checks out the PR locally to test it
gh pr checkout 12
npm install && npm test && npm run dev
gh pr review 12 --approve           # or --request-changes -b "..."

# author merges after approval + green CI (merge commit, NOT squash)
gh pr merge 12 --merge
# keep using the same branch for the next milestone:
git checkout feature/member-2 && git fetch origin && git merge origin/main && git push
```

### 9.6 Resolving a conflict
```bash
git fetch origin
git merge origin/main
# CONFLICT in client/src/shared/NavBar.jsx  → this is M1's file. Keep main's version and ask M1:
git checkout --theirs client/src/shared/NavBar.jsx     # "theirs" = origin/main during a merge
git add client/src/shared/NavBar.jsx
git commit                                             # completes the merge
npm test && git push
```

---

## 10. Commit and Pull Request Workflow

### 10.1 Commit message convention (Conventional Commits)
```
<type>(<scope>): <short imperative summary>

types : feat | fix | test | refactor | docs | chore | style | perf
scopes: M1 → intake, parser, volunteers, auth, shared, ci
        M2 → locations, resolver, aliases, map, review-locations
        M3 → status, fusion, dashboard, alerts, settings, simulator
```
Examples:
- `feat(parser): convert feet/inch/cm/m and ranges to cm`
- `feat(resolver): disambiguate landmarks using volunteer home area`
- `feat(fusion): weighted median with exponential time decay`
- `test(parser): add 5 problem-statement sentences as golden cases`
- `fix(dashboard): stale locations no longer ranked above fresh ones`

Rules: commit at least once per working session. Each commit compiles and keeps the tests green. Do not commit `.env`, `*.sqlite` or `node_modules` (all listed in `.gitignore`).

### 10.2 PR template (`.github/pull_request_template.md`)
```markdown
## What
<!-- feature summary, FR IDs: FR-13, FR-14 -->
## Contract impact
- [ ] No change to docs/CONTRACTS.md
- [ ] Contract changed (label `contract-change`; all 3 members must approve)
## How to test
<!-- steps / seed scenario -->
## Checklist
- [ ] Only files in my owned paths changed (or justified below)
- [ ] Unit + API tests added, `npm test` green locally
- [ ] Merged latest main into my branch
- [ ] Screenshots for UI changes
```

### 10.3 PR rules
| Rule | Detail |
|------|--------|
| PR size | One milestone per PR (about 300–800 lines). At least 4 PRs per member over the project. |
| Reviewers | M1's PRs → reviewed by M2. M2's → by M3. M3's → by M1 (rotation, so everyone reads everyone's code). |
| Review time | Within 24 h. |
| Who merges | The **author**, after 1 approval + green CI. M1 coordinates the merge order at integration points (section 11). |
| Merge method | **Merge commit** (keeps individual history). |
| Contract changes | Separate small PR labeled `contract-change`, approved by all 3, merged **before** the code that depends on it. |
| Release | M1 tags `v0.1` (Phase 2), `v0.5` (Phase 4) and `v1.0` (final) on `main`. |

---

## 11. Integration Dependencies Between Members

### 11.1 Shared contracts (frozen at the end of Phase 0, in `docs/CONTRACTS.md` and `server/src/shared/schemas.js`)
```ts
type Severity = 0 | 1 | 2 | 3 | 4 | 5;
type Passability = 'passable' | 'difficult' | 'impassable';

interface ParsedDepth {            // produced by M1
  depthCm: number | null; depthMinCm: number | null; depthMaxCm: number | null;
  severity: Severity | null; passability: Passability | null; isClosed: boolean;
  confidence: number;              // 0..1
  rule: string;                    // e.g. "body:knee", "unit:ft", "vehicle:rickshaw_barely"
  status: 'parsed' | 'needs_review';
}

interface LocationResolution {     // produced by M2
  status: 'resolved' | 'ambiguous' | 'unresolved';
  locationId: number | null; confidence: number;
  matchedPhrase: string | null; method: 'alias' | 'fuzzy' | 'gps' | 'none';
  candidates: { locationId: number; name: string; score: number }[];   // top 3
}

interface Report {                 // owned by M1, read by M2/M3 through services.reports
  id: number; volunteerId: number; rawText: string; locationText: string | null;
  lat: number | null; lng: number | null; observedAt: string; submittedAt: string;
  depthCm: number | null; severity: Severity | null; passability: Passability | null; isClosed: boolean;
  parseConfidence: number; parseStatus: 'parsed' | 'needs_review' | 'manual';
  locationId: number | null; locationConfidence: number | null;
  locationStatus: 'resolved' | 'ambiguous' | 'unresolved' | 'manual';
}

interface LocationStatus {         // produced by M3
  locationId: number; name: string; areaId: number; areaName: string;
  estDepthCm: number | null; severity: Severity | null; passability: Passability | null;
  confidence: number; freshness: 'fresh' | 'aging' | 'stale';
  hasConflict: boolean; trend: 'rising' | 'falling' | 'steady';
  reportCount: number; lastReportAt: string | null; computedAt: string;
}

// Event bus (emitted ONLY by M1)
'report.created'  { reportId, locationId }
'report.updated'  { reportId, locationId }
'report.relinked' { reportId, oldLocationId, newLocationId }
'report.deleted'  { reportId, locationId }
```

### 11.2 Dependency matrix
| # | Provider → Consumer | Interface | Needed by | Until it is ready, the consumer uses… |
|---|---------------------|-----------|-----------|----------------------------------------|
| D1 | **M1 → all** | Scaffold, `shared/*`, auto-registration, CI | Day 3 | — (blocking; M1's first priority) |
| D2 | **M2 → M1** | `services.locations.resolve()` | Week 3 | `locations/service.fake.js` (always returns location 1, `resolved`) |
| D3 | **M2 → M1** | `<LocationPicker>` component | Week 3 | Plain text input |
| D4 | **M2 → M1** | `services.locations.listAreas()` (volunteer home area) | Week 2 | Fake list of 3 areas |
| D5 | **M1 → M2** | `services.reports.listUnresolved / relinkLocation / moveAllReports` | Week 3 | `intake/service.fake.js` |
| D6 | **M1 → M3** | `services.reports.getRecentForLocations()` + events | Week 3 | `intake/service.fake.js` + manually emitted events in tests |
| D7 | **M2 → M3** | `services.locations.get / getGroupId / listAreas` | Week 3 | `locations/service.fake.js` |
| D8 | **M2 → M3** | `<LocationMap>` component | Week 3 | Plain list instead of a map |
| D9 | **M1 → M3** | `services.volunteers.list()` (reliability page) | Week 4 | Fake |
| D10 | **M3 → M1/M2** | Severity colors are M1's shared `severity.js`; nothing else | — | — |

**Fakes are delivered in Phase 0** by each provider, so no one waits on anyone.

### 11.3 Integration order (M1 coordinates)
1. **Week 3, Monday**: merge M2's gazetteer + resolver PR first (others depend on it).
2. **Week 3, Tuesday**: merge M1's intake PR (now calls the real resolver).
3. **Week 3, Wednesday**: merge M3's fusion + dashboard v1 PR.
4. **Week 3, Thursday**: joint integration session (video call). Run `e2e/full-flow.spec.ts`, fix issues on the owners' branches, then tag `v0.1`.

---

## 12. Development Timeline (6 weeks)

| Phase | When | Member 1 | Member 2 | Member 3 | Exit criteria |
|-------|------|----------|----------|----------|---------------|
| **0. Foundation & contracts** | Days 1–3 | Create repo, scaffold, CI, CODEOWNERS, `shared/*`, auth middleware, `CONTRACTS.md` draft; `intake/service.fake.js` | Review contracts; area/location schema draft; `locations/service.fake.js`; seed data list (real neighborhood) | Review contracts; fusion parameter design; scenario JSON draft | Contracts approved by all 3; everyone runs `npm run dev`; branches pushed |
| **1. Core modules (in isolation)** | Weeks 1–2 | Migrations 2xx; depth parser v1 (units + body + vehicle) with 40 tests; `POST /api/reports`; volunteer CRUD; login; `ReportForm` + preview | Migrations 1xx; area/location/alias CRUD API + UI; extractor + exact/fuzzy resolver with 30 tests; `LocationMap` | Migrations 3xx; decay, weighted median, freshness with 30 tests; status API; `DashboardPage` with fake data; `SummaryCards`, `WorstAreasList` | Each member opens PR #1 (own module, using fakes), reviewed and merged by the end of Week 2 |
| **2. First integration** | Week 3 | Wire the real resolver; `LocationPicker` in the form; emit events; `GET /api/reports` + `ReportsPage` | Area-hint + GPS disambiguation; `getGroupId`; `LocationPicker`; unresolved queue API | Subscribe to events; periodic job; `StatusMap` using `LocationMap`; location detail page | End-to-end: submit → dashboard works. Tag **v0.1** |
| **3. Advanced features** | Week 4 | Parse review queue; manual override; Bangla/Banglish lexicon; hedges/negations/ranges; `MyReportsPage`; volunteer link/QR | Unresolved queue UI + alias learning; location merge; `resolution_log`; 50+ resolver tests | Conflict detection; trend + rapid-rise; alerts page; reliability learning; settings page | All FRs implemented; PR #3 per member |
| **4. Hardening & E2E** | Week 5 | Parser to 60+ cases; validation edge cases; mobile performance (NFR-01); `submit-report.spec.ts` | Resolver edge cases; map polish; `link-unresolved.spec.ts` | Simulator; `dashboard-conflict.spec.ts`, `full-flow.spec.ts`; performance (NFR-02) | CI green including E2E; tag **v0.5** |
| **5. Polish, docs, demo** | Week 6 | README (setup/run), demo script, release notes, final merge coordination | `docs/member-2-locations.md`, UI polish | `docs/member-3-status.md`, demo scenario rehearsal | Acceptance tests pass (section 13); tag **v1.0** |

---

## 13. Final Testing and Acceptance Criteria

### 13.1 Golden test: the five problem-statement sentences
Seed: a volunteer whose home area is "Mirpur 10". Location "Mirpur Govt. Primary School" (landmark, alias "the school", parent "Road 10"). Location "Baitul Aman Mosque" (alias "the mosque", parent "Road 12").

| Input | Expected depth (cm) | Severity | Passability | Location |
|-------|---------------------|----------|-------------|----------|
| "Knee deep near the school" | ≈ 45 (40–55) | 3 | difficult | School → grouped under Road 10, `resolved` |
| "Water up to my ankles" (location field: "Road 10") | ≈ 10 (5–15) | 1 | passable | Road 10, `resolved` |
| "Rickshaw can still pass but barely" (no location, GPS near Road 12) | ≈ 40 (35–50) | 3 | difficult | Road 12 via GPS |
| "About 1.5 feet in front of the mosque" | ≈ 46 (41–50) | 3 | difficult | Mosque → Road 12, `resolved` |
| "Road closed, too deep" (location field: "rd 12") | null, closed | 5 | impassable | Road 12 (fuzzy "rd" → "road") |

### 13.2 Acceptance criteria per member
**M1: Intake & Depth Understanding**
- [ ] A volunteer can submit from a phone-sized screen (360 px wide) without logging in. An invalid or deactivated token is rejected with a clear message.
- [ ] All 5 golden sentences parse as shown in 13.1. At least 60 parser test cases pass. Parser coverage is at least 90%.
- [ ] The preview appears within 1 s of the volunteer stopping typing.
- [ ] Unparseable text ("asdf", "help!!") goes to the parse review queue. A manual correction updates the dashboard within 2 s.
- [ ] Coordinator login is required for every coordinator page and API.
- [ ] Every report change emits the right event (verified by tests).

**M2: Places & Location Intelligence**
- [ ] "the school" resolves to the school in the volunteer's home area when two areas each have a school.
- [ ] Typos ("moskue", "rd10") resolve with confidence ≥ 0.75. At least 50 resolver tests pass.
- [ ] Reports about a landmark and about its road appear as **one** row on the dashboard.
- [ ] Linking an unresolved report with "remember" makes the same phrase resolve automatically next time.
- [ ] Merging two locations moves all their reports, and the dashboard shows one location.
- [ ] `LocationMap` and `LocationPicker` are used by M1's and M3's screens without modification.

**M3: Live Status & Dashboard**
- [ ] With half-life = 120 min, a 2-hour-old report has half the weight of a new one (unit test with a fixed clock).
- [ ] A location whose only report is older than 6 h shows "stale / unknown" and is not ranked as worst.
- [ ] Reports of 45 / 50 / 15 cm within 30 min give a weighted median of about 45 cm and a **conflict** flag plus an alert.
- [ ] A newer "road closed" report overrides older ankle-deep reports within 1 recompute.
- [ ] The dashboard shows the top 10 worst areas, a severity-colored map, counters and conflicts, and refreshes every 30 s.
- [ ] The location detail page lists every contributing report with its weight (explainability).
- [ ] The simulator scenario runs end to end without errors.

### 13.3 System-level acceptance (all members, Week 6)
1. **Full-flow E2E** (`e2e/full-flow.spec.ts`): seed → 3 volunteers submit 8 mixed reports → coordinator resolves 1 unresolved and 1 unparseable report → dashboard ranking matches the expected order → time advances 7 h (injected clock) → all locations become stale.
2. **CI**: lint + unit + API + E2E all green on `main`.
3. **Demo**: `npm install && npm run seed && npm run dev` works on a fresh clone on all 3 laptops.
4. **Git evidence**: each member has at least 25 meaningful commits and at least 4 merged PRs, and their code is only in their owned paths (`git log --author` / `git shortlog -sn` per path).
5. **Usability check**: a non-team person playing Shahana can answer "Which 3 areas are worst right now, and can a rickshaw reach the school?" within 30 seconds of opening the dashboard.
