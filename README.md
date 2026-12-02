# How Deep Is the Water?

Flood-report aggregation for monsoon volunteer coordination. Volunteers send free-text reports
("knee deep near the school", "rickshaw can still pass but barely"). The system turns each one into a
depth, a severity and a location, and shows the coordinator a live "worst areas now" dashboard.

- Team plan: [docs/WORK_BREAKDOWN.md](docs/WORK_BREAKDOWN.md)
- Shared module contracts: [docs/CONTRACTS.md](docs/CONTRACTS.md)

## Stack
React 18 + Vite · Node.js + Express · SQLite (better-sqlite3) · zod · Vitest + Supertest + Testing Library · Playwright

## Getting started
Requires Node.js 20 or newer.

```bash
npm install
cp .env.example .env          # optional; defaults work for local dev
npm run seed                  # creates the DB, coordinator account and demo volunteers (prints report links)
npm run dev                   # API on :3000, web app on :5173
```

- Coordinator: <http://localhost:5173/login> with `shahana@example.org` / `monsoon123` (from `.env.example`)
- Volunteer: open a `/r/<token>` link printed by `npm run seed`, or copy one from the **Volunteers** page

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | API (auto-restarts) + Vite dev server |
| `npm test` | server + client unit/API/component tests |
| `npm run test:e2e` | Playwright end-to-end tests (run `npx playwright install chromium` once first) |
| `npm run lint` | ESLint |
| `npm run migrate` / `npm run seed` | apply migrations / load seed data (idempotent) |
| `npm run build` | production build of the client |

## Layout
```
server/src/app.js           auto-loads every server/src/modules/<name>/index.js
server/src/shared/          db + migrations runner, event bus, service registry, severity, schemas, auth
server/src/modules/
  intake/      (Member 1)   reports, depth parser, review queue
  volunteers/  (Member 1)   volunteers, report links, coordinator login
  locations/   (Member 2)   gazetteer, location resolution
  status/      (Member 3)   fusion, ranking, alerts
server/migrations/          1xx = Member 2, 2xx = Member 1, 3xx = Member 3
client/src/features/        intake, volunteers (M1) · locations (M2) · dashboard (M3); auto-registered
e2e/                        Playwright specs
```

## Git workflow
Work on `feature/member-N`, open a PR to `main`, get one review, and merge with a **merge commit**.
See [docs/WORK_BREAKDOWN.md](docs/WORK_BREAKDOWN.md) sections 9–10.
