# FORGE Developer Guide

This guide describes the checked-in implementation, not a target architecture. The PostgreSQL observations below were made read-only against the configured development database on 2026-12-25. They do not guarantee that another environment has the same state.

## What FORGE does

FORGE is a PC hardware discovery and planning application. Visitors can browse the catalog without signing in, configure an eight-slot PC, see checks that are supported by the catalog data, generate budget/use-case plans, inspect illustrative game/software profiles, and ask the FORGE Agent questions. Cart and current-build state are browser-local. Production authentication now uses a PostgreSQL repository in source; applying and exercising its migration remains pending. Checkout validates against the PostgreSQL catalog but order records remain JSON-file-backed.

Catalog pricing is illustrative rather than live retail pricing. Game/software requirements are planning targets. A compatibility result is only as complete as the specifications and verification metadata for the selected components.

## Technology stack

| Technology | Purpose in this project |
| --- | --- |
| Node.js ESM | API runtime, migration runner, test runtime |
| Native `node:http` | API routing, request parsing, production static serving |
| PostgreSQL | Catalog metadata, categories, and parts |
| `pg` | PostgreSQL pool and client; declared by `server/package.json` |
| React 19 | Client UI and stateful page/component tree |
| Vite 8 | Client development server, proxy, bundling |
| React Router 7 | Client-side routes and navigation |
| Three.js, React Three Fiber, drei | Intro and desktop hero 3D scenes |
| Tailwind CSS Vite plugin and project CSS | Styling/build tooling and existing design system |
| `shared/buildEngine.js` | Shared PC compatibility, budget plan, related-parts, and suitability logic |
| Node built-in `node:test` | Unit and HTTP/integration tests |
| Oxlint | Client linting |

The root `package.json` is a script runner, not a dependency manifest with a root lockfile. The client and server have their own manifests and lockfiles. The server's runtime dependency is `pg`; its HTTP server otherwise uses Node built-ins.

## Architecture overview

```mermaid
flowchart LR
  Browser[React + Vite client]
  API[Node HTTP API]
  PG[(PostgreSQL: catalog, accounts, sessions)]
  JSON[(forge-db.json: orders; legacy auth arrays preserved)]
  Local[Browser storage: cart, build, Agent history]
  AI[Optional OpenAI-compatible provider]
  Static[games.json profiles]
  Engine[shared/buildEngine.js]

  Browser -->|/api via Vite proxy or same-origin| API
  API -->|catalog, production auth, order validation| PG
  API -->|order persistence| JSON
  Browser -->|cart, build, chat history| Local
  API -->|optional chat completion| AI
  API --> Static
  Browser --> Engine
  API --> Engine
```

In development, `scripts/dev.mjs` starts `server/src/dev.js` and Vite. The API uses the same PostgreSQL authentication routes as production; no development mock-auth API is enabled. `client/vite.config.js` proxies `/api` to `127.0.0.1:3001`. In production, `server/src/app.js` loads the API and serves the built `client/dist` SPA from the same HTTP server.

The API constructs a single `pg.Pool` per `startServer()` call, verifies connectivity with `SELECT 1`, runs migrations, and only then listens. The same pool is placed into the HTTP handler context and reused by catalog and order validation handlers. Startup failure closes the pool. SIGINT/SIGTERM handling coordinates startup and shutdown; shutdown closes HTTP and the pool, with pool closure guarded against duplicate calls.

## Repository map

### Backend

| Path | Responsibility |
| --- | --- |
| `server/src/app.js` | Environment loading, `createDbPool`, PostgreSQL readiness, migrations, listen lifecycle, startup cancellation, and graceful shutdown |
| `server/src/dev.js` | Development process wrapper; forwards termination signals |
| `server/src/server.js` | Native HTTP server, API dispatch, cookie-mutation Origin checks, shared request context, static serving, and error serialization |
| `server/src/routes/apiRoutes.js` | Method/path route table for public and PostgreSQL-backed API endpoints |
| `server/src/controllers/` | Request parsing/validation orchestration and HTTP response handlers |
| `server/src/services/catalogRepository.js` | Parameterized PostgreSQL catalog/category queries and row mapping |
| `server/src/services/authRepository.js` | Parameterized PostgreSQL account/session queries, transaction for account+initial session, and row mapping |
| `server/src/services/authService.js` | Registration/login/profile validation, scrypt password hashes, random session token/hash helpers, and public-user projection |
| `server/src/services/agentService.js` | AI provider configuration/request, prompt assembly, response handling, local fallback |
| `server/src/services/localAgent.js` | Deterministic catalog/build/profile-aware local guide |
| `server/src/db/pool.js` | PostgreSQL pool configuration |
| `server/src/db/migrate.js` | Lexically ordered migration loading, migration tracking, transaction handling, advisory locking |
| `server/src/db/migrations/` | Three catalog migrations plus additive `004_account_persistence.sql` |
| `server/src/middleware/http.js` | `HttpError`, JSON body limit/parser, cookies, CORS, and JSON response helpers |
| `server/src/store/fileStore.js` | Synchronous JSON order persistence; legacy user/session arrays are preserved but no longer used for authentication |

`server/src/models/`, `server/src/middleware/`, and `server/src/routes/` contain `.gitkeep` placeholders in addition to the files listed above. Controllers/services are currently the operative code organization; there is no ORM or model layer.

### Frontend and shared logic

| Path | Responsibility |
| --- | --- |
| `client/src/main.jsx` | React providers and BrowserRouter composition |
| `client/src/App.jsx` | Route table; dev-only login/account/checkout guards |
| `client/src/context/CatalogContext.jsx` | Loads PostgreSQL catalog payload during app startup |
| `client/src/services/catalog.js` | `/api/catalog` fetch/cache; exposes catalog products, game profiles, and sample prebuilts |
| `client/src/context/AuthContext.jsx` | Current auth user, boot status, login/logout/profile operations |
| `client/src/services/auth.js` | Production auth/order HTTP calls; selects dev API in Vite development |
| `client/src/services/devAuth.js` | HTTP client for the process-memory dev-session API |
| `client/src/context/BuildContext.jsx` | Current eight-slot build and browser persistence |
| `client/src/context/CartContext.jsx` | Browser-persisted cart state and drawer controls |
| `client/src/pages/CheckoutPage.jsx` | Client checkout form; sends order to `/api/orders` |
| `client/src/pages/AccountPage.jsx` | Standalone Account UI; sample builds/orders/addresses are demonstration data |
| `client/src/data/` | Catalog snapshot/seed material, game/software planning profiles, and sample prebuilt cards |
| `shared/buildEngine.js` | Shared parsing, compatibility evaluation, budget recommendations, and suitability |
| `shared/catalog.js` | Catalog payload normalization and spec display formatting |

## Database guide

### Last verified database state

The read-only inspection connected to database `forge` using role `forge_app`. It found four `public` tables:

1. `catalog_metadata`
2. `categories`
3. `parts`
4. `schema_migrations`

At that inspection, counts were 80 rows in `parts`, 8 in `categories` (10 products per category), and 3 rows in `schema_migrations`. Executed migration filenames were `001_catalog_schema.sql`, `002_catalog_seed.sql`, and `003_category_product_names.sql`. The PostgreSQL server was unavailable during the account-persistence task; these are historical observed values, not confirmation that migration 004 has run.

### Tables and constraints

**`public.catalog_metadata`**

- `id smallint PRIMARY KEY CHECK (id = 1)`
- `metadata jsonb NOT NULL`, constrained to a JSON object
- `snapshot_at timestamptz NOT NULL DEFAULT now()`
- Stores one catalog-level metadata document. Its keys include version, categories, compatibility pairs/policy, currency, generation date, price policy, validation, and verification policy.

**`public.categories`**

- `id text PRIMARY KEY`
- `name text NOT NULL UNIQUE`
- `slug text NOT NULL UNIQUE`
- `sort_order integer NOT NULL UNIQUE CHECK (sort_order > 0)`
- `product_category text NOT NULL UNIQUE` (added in migration 003)

**`public.parts`**

- `id text PRIMARY KEY`
- `category_id text NOT NULL REFERENCES categories(id) ON UPDATE CASCADE ON DELETE RESTRICT`
- `mark`, `name`, and `manufacturer`: required text
- `model_number text NULL`; if present it must not be blank
- `price numeric(12,2) NOT NULL CHECK (price >= 0)`
- `currency text NOT NULL CHECK (length(currency) = 3)`
- `specs jsonb NOT NULL`, object only
- `verification jsonb NOT NULL`, object only
- `compatibility_coverage jsonb NOT NULL DEFAULT '{}'`, object only
- `price_estimate_only boolean NOT NULL DEFAULT false`
- `sort_order integer NOT NULL CHECK (sort_order > 0)`
- Indexes: primary key, `(category_id, sort_order)`, `manufacturer`, and GIN on `specs` using `jsonb_path_ops`.

**`public.schema_migrations`**

- `filename text PRIMARY KEY`
- `executed_at timestamptz NOT NULL DEFAULT now()`
- Created by the migration runner, then populated only after each migration succeeds.

Categories additionally have unique indexes for name, slug, sort order, and product category. In the last observed database, the category-to-part relationship was the only relational FK. The new source migration below defines an account-to-session FK, but its live application remains unverified.

### Account/session schema added in migration 004

`server/src/db/migrations/004_account_persistence.sql` adds:

- `accounts`: UUID primary key; full name; normalized, unique email; phone, country, city, area code and delivery address; existing scrypt salt/hash fields; creation/update timestamps. The database checks trimmed lowercase email and name length.
- `sessions`: UUID primary key; account FK with `ON DELETE CASCADE`; unique 64-character lowercase SHA-256 token hash; creation/expiration timestamps; checks hash format and expiration-after-creation.
- Indexes on `sessions.account_id` and `sessions.expires_at`. Unique constraints index account email and token hash.

This schema contains no plaintext password, raw session token, role, address collection, or password-reset token. Sessions expire after 30 days. Expiration is checked in the session lookup query against PostgreSQL `now()`; expired-row cleanup is available through the repository but is not scheduled.

**Verification boundary:** the migration is in source and is automatically attempted by normal startup after PostgreSQL connectivity verification. This task environment could not connect to PostgreSQL, so no account tables were created here and no live migration result is claimed.

### Startup and migrations

`server/src/db/pool.js:createDbPool(env)` configures host, port, database, role, password, maximum pool size, and a 5-second connection timeout. Defaults are local host `127.0.0.1`, port 5432, database `forge`, role `forge_app`, and pool maximum 10. TLS settings are not explicitly configured in this module.

`server/src/db/migrate.js:runMigrations(pool)`:

1. Acquires one client.
2. Obtains a session-level PostgreSQL advisory lock using fixed namespace/key values.
3. Creates `schema_migrations` if needed.
4. Reads `.sql` files sorted lexically, skips recorded filenames, and wraps each file in its own `BEGIN`/`COMMIT`.
5. Inserts the filename only after its SQL succeeds; rolls back a failed file.
6. Unlocks and releases the client in `finally`.

The runner does not store migration checksums, so edits to a migration already recorded are not detected. Do not edit historical migrations; add a new numbered migration. `002_catalog_seed.sql` inserts/upserts the catalog seed and metadata. Migration 004 is the source-defined account/session migration; the currently configured database reports migrations 001 through 004 as applied. Verify migration status separately for each deployment target.

No separate reset command or database recreation is part of startup. Startup automatically applies pending migrations against the configured database. The application cannot start serving HTTP if verification or migration fails.

For a fresh environment, provision the PostgreSQL database and application role through the organization's approved PostgreSQL administration process, set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD` in the server environment, and run `npm run dev` or `npm start`. The application role needs the privileges required by all pending migrations (including creating tables, constraints and indexes). Do not run these migrations against a production database until backups and account cutover requirements have been checked.

## API guide

Routes are declared in `server/src/routes/apiRoutes.js`. The native server returns JSON `404` for unknown API paths and JSON `405` with `Allow` for a known path with the wrong method. `HEAD` is normalized to `GET`. JSON request bodies are capped at 64 KiB. Errors use `{ error: { code, message, fields? } }`; unexpected exceptions are logged and returned as generic 500 errors.

| Method and route | Purpose and behavior | Auth/storage/status |
| --- | --- | --- |
| `GET /api/health` | `{ status, service, uptimeSeconds, timestamp }`; process health only, not a fresh database health probe | Public; PostgreSQL is checked before server startup |
| `GET /api/catalog` | `{ ...catalogMetadata, products }` | Public; PostgreSQL; 503 if called with no pool |
| `GET /api/catalog/categories` | `{ categories: [{ id, name, slug, productCategory, sortOrder, productCount }] }` | Public; PostgreSQL |
| `GET /api/catalog/categories/:categorySlug/products` | `{ products }`; unknown category gives 404 | Public; PostgreSQL |
| `GET /api/catalog/products?category=...` | `{ products }`, optional category slug; unknown slug gives 404 | Public; PostgreSQL |
| `GET /api/catalog/products/:productId` | `{ product }`; unknown ID gives 404 | Public; PostgreSQL |
| `GET /api/agent/status` | Mode, configured flag, model when enabled, capabilities, disclaimer | Public; environment-based |
| `POST /api/agent/chat` | Body `messages` plus optional `context.page` and `context.build`; returns `{ reply, mode, actions, suggestions }` | Public; PostgreSQL catalog plus `games.json`; local by default, optional external AI |
| `POST /api/auth/register` | Registration fields: full name, email, phone, country, city, area code, delivery address, password, confirmation; creates account and initial session atomically | Public; PostgreSQL; sets `forge_session`; 409 for normalized duplicate email |
| `POST /api/auth/login` | Email and password; creates a new database session on success | Public; PostgreSQL; generic 401 for unknown email or wrong password |
| `POST /api/auth/logout` | Deletes the current session by token hash and clears cookie; safe to repeat | PostgreSQL when a cookie is supplied |
| `GET /api/auth/me` | `{ user }` or `{ user: null }` | Public session introspection; PostgreSQL |
| `PUT /api/auth/profile` | Updates full name, phone, country, city, area code, and address | Requires valid session; PostgreSQL |
| `POST /api/auth/forgot-password` | Validates email format, then returns 501 `password_reset_unavailable` | Public; email/reset flow not implemented |
| `GET /api/orders` | `{ orders }`, sorted newest first | Requires valid session; JSON file store |
| `POST /api/orders` | `items`, delivery details, optional `paymentMethod`, `saveToProfile`, compatibility acknowledgment; returns `{ order, user }` | Requires valid session; validates against PostgreSQL catalog, persists JSON file; only `pay_on_delivery` accepted |

There are no development mock-authentication endpoints or credentials. The PostgreSQL-backed `/api/auth/*` API is used in all environments. There are no API routes for saved builds, persisted carts, address CRUD, catalog mutation, inventory, order administration, roles, or payment processing.

## Authentication and account data

### Production auth API

`server.js` creates one `authRepository` over the existing PostgreSQL pool and puts it in request context. `authController.js` orchestrates HTTP/validation; `authService.js` normalizes/validates input, hashes passwords and tokens, and returns a safe public-user projection; `authRepository.js` owns parameterized database access.

Registration validates fields, normalizes email, uses Node `scryptSync` with a random per-user salt and 64-byte hash, and inserts the account and first session in one transaction. PostgreSQL's unique email constraint resolves concurrent duplicate registrations; the controller maps only that constraint to the existing 409 contract. Login returns one generic invalid-credentials response, creates a cryptographically random 32-byte token, and stores only its SHA-256 digest. The raw value is sent in the cookie only after database persistence succeeds.

Session lookup joins the account and requires `expires_at > now()` in PostgreSQL. Expired or revoked sessions do not authenticate; persistent database rows allow valid sessions to survive process restarts and be shared across API instances. Logout deletes the hash-matched session and clears the cookie. Profile updates write only the validated allowed delivery-profile fields and never update IDs or security fields. `requireUser(req, authRepository)` protects profile and order read/write handlers.

The existing cookie contract remains `forge_session`, HttpOnly, SameSite=Lax, Path `/`, and 30-day Max-Age. Production cookies always include `Secure`; direct TLS and `x-forwarded-proto: https` are also detected, and `FORGE_COOKIE_SECURE=true` forces it in other environments. Clearing uses the same Path/SameSite/Secure attributes. Unsafe account/order requests with an `Origin` are accepted only from the same origin or an exact configured `CORS_ORIGIN`; no-Origin non-browser requests remain allowed. Credentialed CORS ignores wildcard origins.

The profile continues to support one delivery address; there is no address collection API/table. Orders remain in `<FORGE_DATA_DIR>/forge-db.json`. The store no longer exposes user/session operations. If a valid JSON file contains legacy `users` or `sessions` arrays, order-store rewrites preserve those arrays, but authentication does not read them and no automatic import is attempted.

For this implementation, metadata-only inspection found no default `server/data/forge-db.json`, no `.env` setting for `FORGE_DATA_DIR`, and no process `FORGE_DATA_DIR`; therefore no local account/session records were available for import and no local backup was made. This does not establish that other deployment directories are empty. Before deploying to an environment with an existing store, back it up outside the served tree, inventory counts without printing records, and prepare/review an ID-preserving import before switching authentication. Existing sessions are intentionally not migrated.

No email delivery integration exists. `POST /api/auth/forgot-password` continues to return 501 after syntactic email validation; it does not look up accounts or expose reset tokens. No reset-token table or fake delivery path was added.

### Development behavior

The development server runs the same PostgreSQL-backed authentication API as production. No mock credentials, development authentication bypass, or in-memory auth session is registered. Account and checkout access behavior is enforced by the frontend and the authenticated API endpoints.

The account dashboard's sample addresses, orders, and builds are presentation/demo data. It does not retrieve order history or saved-build records from a persistence endpoint. The actual checkout still calls the server order APIs when signed in.

## PC Builder and compatibility engine

`BuildContext` maintains the current selected part per required slot and browser persistence. `CatalogContext` loads `/api/catalog`; `client/src/services/catalog.js` normalizes the response with `shared/catalog.js:getCatalogProducts`. Builder, picker, budget, component, readymade-build, game-detail, and sample-build pages consume this loaded DB-backed product list.

`shared/buildEngine.js:checkBuild(selected)` parses structured product `specs`, checks the eight required slots, and reports errors/warnings/unknowns with rule IDs and evidence. Rules include:

- CPU and motherboard socket match.
- CPU cooler supported socket.
- Motherboard form factor versus case-supported formats.
- Memory generation versus motherboard memory type.
- Liquid-cooler radiator size versus explicitly listed case support.
- GPU length versus case clearance when both fields exist.
- Air-cooler height versus case clearance when applicable and fields exist.
- Partial CPU max power plus GPU board power versus PSU wattage (not total-system power).
- GPU required power connectors versus PSU-listed connectors when both are available.

Missing required data yields unknown/warning rather than inferred compatibility. A build may have no known conflicts but still require review; `compatible` additionally depends on no unknown/warning rules and SKU-level verification. The engine does not establish BIOS support, memory QVL/speeds, M.2 lane sharing, RAM/cooler interference, complete transient/whole-system draw, cable count, fan interference, or regional revisions. Catalog metadata has `compatibilityPairs`, but no runtime code found consumes those pairs; current rule decisions come from product specs and the shared engine.

The engine also generates use-case/budget weighted complete build options and evaluates CPU cores, GPU VRAM, RAM, and storage against the static game/software planning profiles. These are estimates, not benchmark/frame-rate predictions.

## Catalog and JSON data flow

| File | Current use |
| --- | --- |
| `client/src/data/parts.json` | 80-product catalog snapshot containing categories, metadata, and compatibility-pair metadata. It is used by tests as a fake catalog fixture and corresponds to the seed data copied into migration `002_catalog_seed.sql`; runtime frontend catalog reads use PostgreSQL. Retain as seed/reference/test material until an explicit data/versioning policy replaces it. |
| `client/src/data/games.json` | Ten game/software planning profiles imported by the frontend and read by both server Agent implementations. It is not PostgreSQL-backed. |
| `client/src/data/prebuilts.json` | Two sample prebuilt concepts imported by `client/src/services/catalog.js`; the exported `getPrebuiltsSync()` has no application caller found in source search. It is not a real stocked product table. |
| `server/src/db/migrations/002_catalog_seed.sql` | SQL seed for eight categories, 80 parts, and the metadata snapshot. This is large generated SQL and executed once through migration tracking. |

The catalog API retains metadata such as `compatibilityPairs` in its top-level response while returning products from `parts` joined to `categories`. `getPartsSync()` returns the products array, not the wrapper. Product IDs and category mappings were confirmed from the database, 10 products per each of the 8 categories.

Do not delete JSON data as part of routine database work. The product snapshot is a test/seed artifact, and `games.json` is live input to the local Agent. Any retirement requires explicit reference, migration, and test-fixture replacement work.

## Cart, checkout, and orders

The cart (`forge.cart.v1`) and current build (`forge.build.v1`) are browser-local. Checkout sends selected cart lines to `POST /api/orders`. The API reads current products from PostgreSQL, resolves IDs, recomputes prices, checks quantity bounds, checks all eight parts for build items, and rejects known incompatibilities. Compatibility requiring review must be acknowledged. It accepts pay-on-delivery only and stores a delivery snapshot with each order.

After validation, an order and optional profile update are written through separate file-store operations. Order history is in that same JSON file. There is no PostgreSQL order transaction, foreign key, inventory reservation/decrement, payment gateway, cancellation/refund, or fulfillment status workflow. The stored initial status is `recorded`.

## FORGE Agent

The client sends messages and current page/build context to `/api/agent/chat`. The server validates/limits the messages and context, loads products from PostgreSQL, and calls `generateAgentReply`. Without `AI_API_KEY`, deterministic `localAgent.js` answers using the catalog, build engine, and `games.json`. With a key, `agentService.js` sends a server-side chat-completions request, with timeout and a local fallback. The key is not returned in status responses or sent to the browser. The browser also has a scripted local fallback if the API is unavailable.

Agent status currently reports configuration and capability labels, not a database health check. Generated action paths are filtered by a `startsWith('/')` check; this accepts `//host` network-path references, so action paths are not strictly guaranteed to remain internal (see report/security findings).

## Development setup

1. Install Node.js 20.12+.
2. Install client and server dependencies as shown in [Quick start](../README.md#quick-start).
3. Create a PostgreSQL database and role with the privileges required to create/read/update the catalog schema. Defaults in `.env.example` are database `forge`, role `forge_app`, and local host/port; use a local-only password.
4. Copy `.env.example` to `.env` and set `DB_PASSWORD` for the local database. The server loads the root `.env` when Node's `process.loadEnvFile` is available. Do not commit `.env` or paste credentials into issues/reports.
5. Run `npm run dev`. Startup verifies database access, applies pending numbered migrations, then starts the HTTP API and Vite. There is no separate seed command; the SQL seed migration runs through the migration runner.
6. Run `npm test`, `npm run build`, and `npm run lint` as appropriate.

Important environment variables are documented in the root [README](../README.md#environment-configuration) and `.env.example`. `VITE_AGENT_API_URL` is a client build-time override; normally leave it empty so relative `/api` requests use the Vite proxy or same-origin production server.

Authentication-focused tests can be run with `node --test tests/auth.test.mjs tests/authRepository.test.mjs tests/server.test.mjs tests/migrations.test.mjs`. The latest full `npm test` run passed 54 tests. These auth tests use a test-only in-memory repository and SQL-query mocks; they do not prove that the migration or queries have run against a live PostgreSQL server.

## Coding and migration conventions

- Use ESM and the existing module boundaries: routes dispatch to controllers, controllers validate/orchestrate, and services/repositories own domain and persistence logic.
- Keep shared business rules in `shared/` where both client and server need identical behavior.
- Keep external-provider credentials server-only.
- Parameterize PostgreSQL values (`$1`, `$2`, ...) and use the existing pool; do not make a pool per request.
- Put schema changes in a new ordered `.sql` migration. Do not rewrite an applied migration; the tracking table stores filenames but no checksum.
- Keep public routes usable without auth. Enforce authorization in backend handlers for every private operation; frontend guards are UX, not a security boundary.
- Add focused tests in the existing `tests/*.test.mjs` setup. Migration and server tests use mocks/temporary directories; do not run destructive DDL against the development database.
- Preserve the established behavior and report unknown compatibility facts instead of treating absent specs as compatible.

## Known limitations and contribution workflow

Known limitations include JSON-file order persistence, browser-local cart/current build, sample-only account dashboard data, no password-reset email, no real payments or stock, no admin API, static game/software profile data, and incomplete physical compatibility evidence. Migration 004 is applied in the currently inspected database; implementation tests also use a repository test double and SQL-query mocks. The detailed status and manual verification steps are in [BACKEND_INSPECTION_REPORT.txt](./BACKEND_INSPECTION_REPORT.txt).

For a backend change:

1. Identify which data source currently owns the data and inspect its route/controller/service/tests.
2. Define behavior and failure conditions before changing storage.
3. Add a migration only when required; keep it additive and safe for existing data.
4. Preserve public browsing and test authenticated operations with both unauthenticated and authenticated requests.
5. Run the smallest relevant tests, then the full suite/build/lint when the surface warrants it.
6. Verify results against actual source and database metadata; don't expose secrets or copy user records into logs.
