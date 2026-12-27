# PSG Inventory

A ticket-inventory app for Paris Saint-Germain matches: a NestJS REST API plus a SvelteKit web app
([`web/`](web)). Track ticket listings, sales and gifts, monitor financial performance, and fetch
live match data from the Football Data API.

## Features

- JWT authentication with refresh tokens and role-based access control (USER / ADMIN)
- Ticket sales with status tracking: `PENDING` → `SOLD` / `CANCELLED` / `GIFTED`
- Gifts: a `GIFTED` sale is tied to a named recipient (per-user recipient list, `GET /recipients`);
  `scripts/ungift-sale.ts` (`npm run ungift`) reverts a gift
- Automatic profit calculation accounting for PSG's 12% commission
- Season passes (price, seat, per-sale allocation) and season amortization
- Financial summaries (current season, specific season, all-time)
- CSV sales import: preview → validate → commit, with batch delete
- `POST /ask`: natural-language questions about your inventory, answered by Google Gemini
  (optional, rate limited per user)
- Match data sync from the Football Data API
- Redis caching with smart invalidation
- Daily job (midnight) cancelling `PENDING` sales whose match has already started
- Installable PWA web app (SvelteKit on Cloudflare Workers)
- Playwright end-to-end suite, run in CI

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | NestJS 12 (Express) |
| Language | TypeScript 6 |
| Database | PostgreSQL + Prisma 6 |
| Cache | Redis |
| Auth | JWT + Passport.js + bcrypt |
| External API | Football Data API v4 |
| LLM | Google Gemini (`@google/genai`) |
| Web | SvelteKit 3 + Svelte 5 + Tailwind 4, deployed on Cloudflare (`web/`) |
| Testing | Vitest (unit + real-database integration), Playwright (e2e) |

## Prerequisites

- Node.js 24.21.0 (pinned in `package.json` `engines` and CI)
- Docker (runs the local PostgreSQL *and* Redis used in dev/test — see [Local Stack](#local-stack))

## Installation

```bash
git clone https://github.com/Sufiane/psg_inventory.git
cd psg_inventory
npm install
```

Copy `.env.example` to `.env` and fill in the values (see [Environment Variables](#environment-variables)),
start the local stack, then run migrations and seed the demo accounts:

```bash
npm run local:db:up
npm run local:db:migrate
npm run local:db:seed
```

## Local Stack

Local dev and tests run against disposable PostgreSQL and Redis containers defined in
[`docker-compose.yml`](docker-compose.yml) — never against the production database.

```bash
npm run local:db:up      # start postgres + redis, wait for both to be healthy
npm run local:db:migrate # apply migrations (prisma migrate deploy)
npm run local:db:seed    # seed demo accounts (see Demo Accounts below)
npm run local:db:down    # stop the containers, keep the data
npm run local:db:destroy # stop the containers and delete their volumes
```

`DATABASE_URL` and `REDIS_URL` in `.env.example` already point at these containers. The production
connection string (Aiven, via Railway) only belongs in the deployed environment's config — never in a
local `.env`, since any `prisma migrate`/seed run acts on whichever `DATABASE_URL` is active.

### Running several checkouts at once

The compose file takes its project name and host ports from `.env`, so each checkout can own a
private stack instead of sharing one:

| Variable | Purpose |
|---|---|
| `COMPOSE_PROJECT_NAME` | Namespaces the containers and volumes |
| `POSTGRES_PORT` | Host port for PostgreSQL (container side stays 5432) |
| `REDIS_PORT` | Host port for Redis (container side stays 6379) |

Give each checkout a distinct project name and port pair, and keep `DATABASE_URL` / `REDIS_URL` in
step with them. In Conductor this is automatic: `.conductor/settings.local.toml` derives all of it
from `CONDUCTOR_WORKSPACE_NAME` and `CONDUCTOR_PORT`, and the archive script destroys only that
workspace's own containers and volumes.

## Environment Variables

Validated at boot by [`src/env.schema.ts`](src/env.schema.ts); see [`.env.example`](.env.example).

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes (Prisma) | PostgreSQL connection string |
| `JWT_SECRET` | yes | Secret key for signing JWT tokens |
| `JWT_EXPIRES` | yes | Access token expiration (e.g. `1d`) |
| `FOOTBALL_DATA_API_KEY` | yes | API key for [football-data.org](https://www.football-data.org) |
| `REDIS_URL` | yes | Redis connection string |
| `REFRESH_TOKEN_EXPIRES_SEC` | no | Refresh token lifetime in seconds (default 7 days) |
| `FRONTEND_ORIGIN` | no | Comma-separated CORS origins (default `http://localhost:5173`) |
| `PORT` | no | Server port (default 7777) |
| `GEMINI_API_KEY` | no | Enables `POST /ask`; without it the app boots and only `/ask` fails |
| `ASK_RATE_LIMIT_PER_HOUR` | no | Max `/ask` questions per user per hour (default 20) |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | no | [`@nestjs/observe`](https://observe.nestjs.com) telemetry; unset = off |

## Running the App

```bash
# Development (watch mode)
npm run start:dev

# Production
npm run build
npm run start:prod
```

The server starts on port **7777** by default. `GET /health` is public (`?db=true` also checks the
database).

### Web app

```bash
cd web
npm install
echo "BACKEND_URL=http://localhost:7777" > .dev.vars  # backend the app proxies to
npm run dev                                           # http://localhost:5173
```

Other scripts: `npm run build`, `npm run preview`, `npm test`, `npm run lint`, `npm run typecheck`.
`web/` has its own `package.json` and lockfile.

### Production migrations

Railway runs `npm run db:migrate:deploy` (`prisma migrate deploy`) as the `deploy.preDeployCommand`
in [`railway.json`](railway.json) before each start. A failing migration fails the deploy and the
previous release keeps serving. Migrations must stay backward-compatible with the previous
release: if the app fails to start after a successful migration, the old release runs against the
new schema.

Prisma 7 reads its connection from [`prisma.config.ts`](prisma.config.ts) (`DATABASE_URL`, optional
`SHADOW_DATABASE_URL`) and the client is generated into the gitignored `src/prisma/generated/` by
`npm install` (`postinstall`) and `npm run build`. Re-run `npx prisma generate` after editing
`schema.prisma`.

On a database not yet managed by `prisma migrate` (no `_prisma_migrations` table, or recorded
history that differs from `src/prisma/migrations`), the first run fails with P3005. Baseline first
with `prisma migrate resolve --applied <name>`.

## Demo Accounts

Seeded by `npm run local:db:seed` (re-running wipes & re-seeds these two users only).

The seed also generates a synthetic fixture list — home and away matches across the current and
previous season, with results on the ones already played — so a fresh database is usable without a
Football Data API key. Seasons are derived from today's date, not hardcoded. A season that already
holds real synced matches is left untouched.

| Email | Password | Setup |
|---|---|---|
| `demo1@psg.fr` | `demo1234` | 1 season pass current season, 1 season pass previous season, sales on each |
| `demo2@psg.fr` | `demo1234` | 2 season passes same current season, each sale allocated across both passes |

## Tests

```bash
npm run test              # unit tests (Vitest, src/**/*.spec.ts)
npm run test:cov          # with coverage report
npm run test:integration  # real-database specs (src/**/*.int-spec.ts); needs the local stack, migrated
npm run typecheck && npm run lint && npm run lint:deps
```

The web app has its own `npm test` (Vitest) under `web/`.

## E2E Tests

Playwright specs in [`e2e/`](e2e) cover the critical paths end to end: login, dashboard, matches,
accounting, sale create/SOLD/GIFTED/delete, CSV sales import, commission, and season-pass
create/update/delete. `e2e/` is its own npm
package (own `package.json`, own lockfile) — install its dependencies separately from
the root.

API checks go in `e2e/tests/*.api.e2e-spec.ts`, use the `request` fixture and
`loginAsE2eUser`.

Requires the local stack, a built+running backend, and a built+previewed frontend, all
talking to each other on fixed ports. **`FRONTEND_ORIGIN` must be set to the frontend
preview's origin (`:4173`), not left at its `:5173` dev-server default** — the backend's
CORS check otherwise rejects every request from the e2e run.

```bash
# 1. Local stack + seed data
npm run local:db:up
npm run local:db:migrate
npm run local:db:seed:e2e

# 2. Backend, built and started in the background
FRONTEND_ORIGIN=http://localhost:4173 npm run build
FRONTEND_ORIGIN=http://localhost:4173 npm run start:prod &

# 3. Frontend, built and previewed in the background (needs BACKEND_URL at runtime).
# `vite preview`'s Miniflare emulation reads `.dev.vars`, not process env, so a plain
# `BACKEND_URL=... npm run preview` is silently ignored in favor of wrangler.jsonc's
# committed prod URL — write .dev.vars instead.
cd web
npm install
echo "BACKEND_URL=http://localhost:7777" > .dev.vars  # must match the backend's default PORT (see "Running the App")
npm run build
npm run preview &
cd ..

# 4. Run the suite
cd e2e
npm install
npx playwright install --with-deps chromium
npm test
```

CI runs this same sequence (plus `npm run test:integration`) automatically on every pull request as the required `E2E`
check (see [`.github/workflows/ci.yml`](.github/workflows/ci.yml)) — a failing e2e run
blocks merge the same way a failing `checks` run does.

On failure, inspect `e2e/playwright-report/` locally (open `index.html`), or download
the `playwright-report` artifact from the failed CI run's Actions summary page.

## API Overview

All endpoints except `POST /users`, `POST /users/login`, `POST /auth/refresh` and `GET /health`
require a `Bearer` JWT token. Admin endpoints additionally require the `ADMIN` role.

### Users & auth
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/users` | Public | Register a new user |
| POST | `/users/login` | Public | Login, returns access + refresh tokens |
| POST | `/auth/refresh` | Public | Exchange a refresh token for a new token pair |
| POST | `/auth/logout` | JWT | Revoke a refresh token |

### Matches
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/matches/current-season` | JWT | List matches for the current season |
| GET | `/matches/season/:seasonStartYear` | JWT | List matches for a given season |
| GET | `/matches/:matchId` | JWT | Get a single match |

> All match endpoints accept `?withResult=true` to include match results.

### Sales
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/sales` | JWT | List the authenticated user's sales |
| GET | `/sales/current-season` | JWT | Sales for the current season |
| GET | `/sales/season/:seasonStartYear` | JWT | Sales for a given season |
| GET | `/sales/grouped` | JWT | Sales grouped by match |
| GET | `/sales/match/:matchId` | JWT | Sales for one match |
| GET | `/sales/commission` | JWT | The commission rate |
| GET | `/sales/:saleId` | JWT | Get a single sale |
| POST | `/sales` | JWT | Create a sale (optional `status`, `recipientName`; `listedPrice` optional for GIFTED) |
| POST | `/sales/update` | JWT | Update an existing sale |
| DELETE | `/sales/:saleId` | JWT | Delete a sale |

### Sales import (CSV)
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/sales/import/preview` | JWT | Upload a CSV (multipart `file`, max 512 KB) and get a draft |
| POST | `/sales/import/validate` | JWT | Re-validate an edited draft |
| POST | `/sales/import/commit` | JWT | Create the sales from a draft |
| DELETE | `/sales/import/:batchId` | JWT | Delete an imported batch |

### Season passes
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/season-passes` | JWT | List season passes |
| GET | `/season-passes/current-season` | JWT | Passes for the current season |
| GET | `/season-passes/:passId` | JWT | Get a pass |
| POST | `/season-passes` | JWT | Create a pass |
| PUT | `/season-passes/:passId` | JWT | Update a pass |
| DELETE | `/season-passes/:passId` | JWT | Delete a pass |

### Recipients & Ask
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/recipients` | JWT | List the user's gift recipients |
| POST | `/ask` | JWT | Ask a natural-language question (`question`, 3–500 chars) |

### Accounting
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/accounting/current-season` | JWT | Financial summary for the current season |
| GET | `/accounting/all-time` | JWT | All-time financial summary |
| GET | `/accounting/season/:seasonStartYear` | JWT | Summary for a given season |
| GET | `/accounting/amortization/:seasonStartYear` | JWT | Season-pass amortization for a season |

### Admin
| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/admin/matches/load/current-season` | JWT + ADMIN | Sync current season matches from Football Data API |
| POST | `/admin/matches/load/:seasonStartYear` | JWT + ADMIN | Sync a specific season from Football Data API |
| POST | `/admin/matches` | JWT + ADMIN | Manually create a match |
| POST | `/admin/users/cache/flush` | JWT + ADMIN | Flush a user's cached data |
| POST | `/cron/cancel-sales` | JWT + ADMIN | Run the stale-sale cancellation job now |

## Project Structure

```
src/
├── api/
│   ├── users/          # Registration & login
│   ├── matches/        # Match endpoints
│   ├── sales/          # Sales CRUD, gifts (usecases/)
│   ├── sales-import/   # CSV import
│   ├── season-passes/  # Season passes
│   ├── recipients/     # Gift recipients
│   ├── accounting/     # Financial reporting
│   ├── ask/            # LLM Q&A
│   ├── health/         # Health check
│   └── admin/          # Admin-only operations
├── auth/               # JWT & Local strategies, refresh tokens
├── db/                 # Prisma database layer
├── football-data/      # Football Data API client
├── llm/                # Gemini client
├── redis/              # Redis caching service
├── crons/              # Scheduled tasks
├── common/             # Exception handling
├── shared/             # Guards, decorators, constants, utils
├── prisma/
│   ├── schema.prisma   # Database schema
│   └── migrations/
└── env.schema.ts       # Environment variable validation
shared/                 # Branded types shared by backend and web (@psg/shared)
web/                    # SvelteKit web app (own package.json)
e2e/                    # Playwright suite (own package.json)
scripts/                # Seeds and ungift CLI
docs/                   # Specs, plans, tech-debt
```
