# Module Contracts

> Shared interfaces between the three members' modules. **Any change here needs a `contract-change`
> PR approved by all three members, merged before the code that depends on it.**
> Source of truth in code: `server/src/shared/schemas.js` (zod), `server/src/shared/severity.js`,
> `server/src/shared/eventBus.js`.

Status: **DRAFT v1 by Member 1. Needs approval from Member 2 and Member 3.** Open questions are in section 9.

---

## 1. Severity scale (shared by everyone)

| Severity | Depth | Label | Passability |
|---|---|---|---|
| 0 | 0 cm | Dry | passable |
| 1 | 1–15 cm | Ankle | passable |
| 2 | 16–35 cm | Shin | passable (rickshaw OK) |
| 3 | 36–55 cm | Knee | difficult |
| 4 | 56–100 cm | Waist | impassable (vehicles) |
| 5 | > 100 cm **or road closed** | Dangerous / closed | impassable |

- Server: `server/src/shared/severity.js` provides `severityFromDepth(cm)`, `passabilityFromSeverity(sev)` and `severityLabel(sev)`.
- Client: `client/src/shared/severity.js` (labels in English and Bangla, plus colours) and `<SeverityBadge severity={n} />`. **Use these colours for map markers and the dashboard**, so the severity colours look the same everywhere.

## 2. Types

```ts
type Severity = 0 | 1 | 2 | 3 | 4 | 5;
type Passability = 'passable' | 'difficult' | 'impassable';

interface ParsedDepth {            // produced by M1's depth parser
  depthCm: number | null;          // null when only "road closed" is known
  depthMinCm: number | null;
  depthMaxCm: number | null;       // null = open-ended ("at least 60 cm")
  severity: Severity | null;       // null only when status = 'needs_review' and nothing was read
  passability: Passability | null;
  isClosed: boolean;               // true => severity 5
  confidence: number;              // 0..1
  rule: string;                    // e.g. "body:knee", "unit:feet:about+vague:submerged"
  status: 'parsed' | 'needs_review';   // needs_review when confidence < 0.4
  explanation?: string;            // human-readable, for UI only (not stored)
}

interface LocationResolution {     // produced by M2's services.locations.resolve()
  status: 'resolved' | 'ambiguous' | 'unresolved';
  locationId: number | null;       // required when status = 'resolved'
  confidence: number;              // 0..1
  matchedPhrase: string | null;
  method: 'alias' | 'fuzzy' | 'gps' | 'none';
  candidates: { locationId: number; name: string; score: number }[];   // top 3
}

interface Report {                 // owned by M1, read by M2/M3 through services.reports
  id: number; volunteerId: number;
  rawText: string; locationText: string | null; lat: number | null; lng: number | null;
  observedAt: string;              // ISO-8601 UTC; when the volunteer saw the water
  submittedAt: string;             // ISO-8601 UTC; when the server received it
  depthCm: number | null; depthMinCm: number | null; depthMaxCm: number | null;
  severity: Severity | null; passability: Passability | null; isClosed: boolean;
  parseConfidence: number | null; parseRule: string | null;
  parseStatus: 'parsed' | 'needs_review' | 'manual';      // manual = set by coordinator, confidence 1
  locationId: number | null; locationConfidence: number | null;
  locationStatus: 'resolved' | 'ambiguous' | 'unresolved' | 'manual';
  deletedAt: string | null;
}

interface LocationStatus {         // produced by M3
  locationId: number; name: string; areaId: number; areaName: string;
  estDepthCm: number | null; severity: Severity | null; passability: Passability | null;
  confidence: number; freshness: 'fresh' | 'aging' | 'stale';
  hasConflict: boolean; trend: 'rising' | 'falling' | 'steady';
  reportCount: number; lastReportAt: string | null; computedAt: string;
}
```

All timestamps are ISO-8601 strings in UTC (`2026-07-01T10:00:00.000Z`), and they sort correctly as plain strings.

## 3. Events (in-process, `ctx.eventBus`)

**Only M1's intake module emits `report.*` events.**

| Event | Payload | Emitted when |
|---|---|---|
| `report.created` | `{ reportId, locationId }` | a volunteer submits a report (`locationId` may be `null`) |
| `report.updated` | `{ reportId, locationId }` | the coordinator corrects depth/severity |
| `report.relinked` | `{ reportId, oldLocationId, newLocationId }` | `relinkLocation` or `moveAllReports` (one event per report) |
| `report.deleted` | `{ reportId, locationId }` | the coordinator soft-deletes a report |

Listener errors are caught and logged by the bus, so a failing listener never breaks the request that emitted the event. Listeners should be quick; do heavy work asynchronously.

## 4. Services (in-process, `ctx.services`)

Look services up **when you call them** (`ctx.services.get('locations')`), not at require time. Always handle a missing service until its owner's PR is merged.

### 4.1 `services.reports` (M1, `server/src/modules/intake`)
```js
getRecentForLocations(locationIds: number[], sinceIso: string): Report[]
//   non-deleted, parseStatus in ('parsed','manual'), observedAt >= sinceIso, oldest first
listUnresolved({ page = 1, pageSize = 50 }): Report[]
//   locationStatus in ('ambiguous','unresolved'), non-deleted, newest first
relinkLocation(reportId: number, locationId: number, byUserId?: number): Report
//   sets locationStatus 'manual', locationConfidence 1; emits report.relinked; 404 error if missing
moveAllReports(fromLocationId: number, toLocationId: number): number
//   for location merge; emits report.relinked per report; returns count
get(id: number): Report | null
```
**Fake for tests:** `server/src/modules/intake/service.fake.js` provides `createFakeReportsService({ reports, eventBus })` and `sampleReport(overrides)`.

### 4.2 `services.volunteers` (M1, `server/src/modules/volunteers`)
```js
get(id): { id, name, phone, homeAreaId, reportToken, active, createdAt } | null
getByToken(token): same | null
list({ includeInactive = true } = {}): Volunteer[]
```

### 4.3 `services.locations` (M2, `server/src/modules/locations`)
```js
resolve(text: string, { locationText?: string|null, lat?: number|null, lng?: number|null, areaHint?: number|null }): LocationResolution
get(id): { id, name, areaId, parentId, type, lat, lng } | null
getGroupId(id): number          // canonical road id (follows merged_into_id, then parent_id)
listByArea(areaId): Location[]
listAreas(): { id, name, ... }[]
```
How M1 calls it: intake calls `resolve(report.text, { locationText, lat, lng, areaHint: volunteer.homeAreaId })`. If the service is missing, throws, or returns something that fails the `LocationResolution` schema, the report is still saved with `locationStatus: 'unresolved'`. **The location step must never lose a report.** Only `resolved` results store a `locationId`. `ambiguous` results are stored without one and appear in M2's queue through `listUnresolved()`.

M2 also owes a fake, `server/src/modules/locations/service.fake.js` (see section 9).

### 4.4 `services.status` (M3, `server/src/modules/status`)
```js
recompute(locationId): LocationStatus
getStatus(locationId): LocationStatus | null
```

## 5. Backend module contract (`server/src/modules/<name>/index.js`)

`server/src/app.js` loads every folder in `src/modules/` that has an `index.js`. **Never edit `app.js` to add routes.**

```js
module.exports = {
  name: 'locations',
  init(ctx) { /* register services, subscribe to events */ },   // ctx = { db, eventBus, services, clock }
  createRouter(ctx) { return express.Router(); },              // mounted at /api
  start(ctx) { /* optional background job */ return () => {/* stop */}; },
};
```
- `ctx.clock.now()` returns a `Date`. **Never call `new Date()` for business time**, because tests inject `createFixedClock()` from `shared/clock.js`.
- Errors: throw `badRequest / notFound / ...` from `shared/errors.js`, and wrap async handlers in `asyncHandler`. Validate input with zod and `parseOrThrow` from `shared/validate.js`.
- Auth middleware: `requireCoordinator` (Bearer JWT, sets `req.user`) and `requireVolunteerToken(services)` (header `X-Report-Token`, sets `req.volunteer`), both in `shared/auth.js`.
- Error JSON: `{ error: { code, message, details?: [{ field, message }] } }`.
- Tests build an app with only the modules they need, and fakes for the rest:
  `createApp({ db, clock, modules: ['status'], services: { reports: fakeReports, locations: fakeLocations } })`.

## 6. Database

| Range | Owner | Tables |
|---|---|---|
| `1xx_*.sql` | M2 | areas, locations, location_aliases, resolution_log |
| `2xx_*.sql` | M1 | coordinators, volunteers, reports |
| `3xx_*.sql` | M3 | location_status, status_history, volunteer_reliability, alerts, fusion_settings |

- Migrations run in file-name order (`server/src/shared/db.js`). Each file runs once and is recorded in `schema_migrations`.
- **Each table has exactly one writer, its owner.** Other modules use the owner's service.
- **Cross-module references are not database foreign keys** (`volunteers.home_area_id → areas.id`, `reports.location_id → locations.id`, M3's `location_id`/`volunteer_id`). Each module's migrations and tests can then run without the others. The owner checks references through the other module's service when that service is available. *(This changes WORK_BREAKDOWN.md 5.1.3; see section 9.)*

## 7. Frontend feature contract (`client/src/features/<name>/index.jsx`)

`client/src/featureRegistry.js` collects every feature. **Never edit `App.jsx`.**

```jsx
export default {
  routes: [{ path: '/x', element: <Page />, auth: 'coordinator' | 'public', layout: 'app' | 'bare' }],
  nav:    [{ label: 'X', path: '/x', order: 10 }],
};
```
- Default `auth` is `'coordinator'` and default `layout` is `'app'`. Volunteer pages use `auth: 'public', layout: 'bare'`.
- If no feature owns `/`, it redirects to the first nav item. **M3: the dashboard should claim `/`.**
- Nav order: dashboard 10, reports 20, reports to read 30, locations 40–50, volunteers 60, alerts/settings 70+.
- Use `api()` from `client/src/api/client.js`. It adds the coordinator token and throws `ApiError { status, code, message, details }`.

### Shared components exported by M2 (used by M1 and M3)
```jsx
// client/src/features/locations/components/LocationPicker.jsx  (used by M1's report form)
<LocationPicker id value={string} onChange={(sel: { locationId: number|null, name: string }) => void}
                areaId={number|null} placeholder={string} />
// client/src/features/locations/components/LocationMap.jsx     (used by M3's StatusMap)
<LocationMap markers={[{ id, lat, lng, color, label, onClick }]} areas center zoom />
```
M1's form loads `LocationPicker` automatically if the file exists, and otherwise shows a text input.

## 8. HTTP API owned by M1

| Method & path | Auth | Body / query → response |
|---|---|---|
| `POST /api/auth/login` | — | `{ email, password }` → `{ token, coordinator }` |
| `GET /api/auth/me` | coordinator | → `{ coordinator }` |
| `GET /api/volunteers/me` | volunteer token | → `{ volunteer: { id, name, homeAreaId } }` |
| `GET /api/volunteers?includeInactive=` | coordinator | → `{ volunteers: [...with reportLink] }` |
| `POST /api/volunteers` | coordinator | `{ name, phone?, homeAreaId? }` → 201 `{ volunteer }` |
| `GET/PATCH /api/volunteers/:id` | coordinator | PATCH `{ name?, phone?, homeAreaId?, active? }` |
| `POST /api/volunteers/:id/link` | coordinator | regenerate the personal link → `{ volunteer }` |
| `POST /api/parse/preview` | volunteer or coordinator | `{ text }` → `{ parsed: ParsedDepth }` |
| `POST /api/reports` | volunteer token | `{ text, locationText?, lat?, lng?, observedAt? }` → 201 `{ report, parsed }` |
| `GET /api/reports/mine` | volunteer token | → `{ reports }` (last 20) |
| `GET /api/reports` | coordinator | `volunteerId, locationId, parseStatus, locationStatus, from, to, includeDeleted, page, pageSize` → `{ items, total, page, pageSize }` (items include `volunteerName`, `locationName`) |
| `GET /api/reports/:id` | coordinator | → `{ report }` |
| `PATCH /api/reports/:id/depth` | coordinator | `{ depthCm? , severity?, isClosed? }` → `{ report }` |
| `DELETE /api/reports/:id` | coordinator | → 204 (soft delete) |
| `GET /api/review/parsing` | coordinator | → `{ items, total, page, pageSize }` (oldest first) |

Limits: `text` 2–1000 characters. `observedAt` must not be more than 5 minutes in the future or more than 24 hours in the past. Each volunteer can send at most 20 reports per 10 minutes (HTTP 429 after that).

## 9. Open questions to agree on (Phase 0)

1. **Cross-module foreign keys** (section 6): M1 proposes no database-level foreign keys across modules. M2 and M3 need to accept this.
2. **`services.locations` fake:** M2 to add `server/src/modules/locations/service.fake.js`. M1's own tests use a stand-in in `server/tests/helpers/testApp.js` until then.
3. **`GET /api/areas` response shape:** M1's volunteer form expects `{ areas: [{ id, name }] }`.
4. **M2's `LocationPicker` `onChange` payload:** `{ locationId, name }`, as in section 7. M1 sends only the text to the server.
5. **Area ids for seeds:** M1's volunteer seed (`seeds/20_*`) assumes M2's seed creates areas 1–3 and stores `null` if they are missing.
6. **`getRecentForLocations` filtering:** it excludes `needs_review` reports (no reliable depth). M3 to confirm that this is what fusion wants.
