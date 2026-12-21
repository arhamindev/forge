# FORGE — Complete Project Audit & Technical Documentation

> **Audit date:** 2026-12-21  
> **Project root:** `C:\Users\Asus\OneDrive\Desktop\Forge`  
> **Audit type:** Read-only source inspection, static checks, tests, lint, and a build verification rendered to a temporary directory.  
> **Scope rule followed:** No existing project source, data, dependencies, or untracked assets were modified. The only file created in the project is this report.  
> **Verification caveat:** This audit inspected source and ran Node tests, Oxlint, and a production Vite build. It did **not** perform a fresh interactive browser/device QA pass. Any runtime/UI/deployment behavior not directly verified is marked **Needs Verification**.

---

## 1. Project Structure

### 1.1 Top-level layout

```text
Forge/
├── .env.example              # Documented server/client environment variables (no real secrets)
├── .gitignore                # Ignores node_modules, client/dist, .env, server/data, logs, etc.
├── README.md                 # Project overview, setup, routes, behavior notes
├── package.json              # Root scripts only; no root dependencies
├── scripts/
│   └── dev.mjs               # Starts API server + Vite dev server together
├── client/                   # React 19 + Vite 8 SPA
├── server/                   # Zero-dependency Node.js HTTP API + static file server
├── shared/
│   └── buildEngine.js        # Shared PC build/compatibility/recommendation engine
└── tests/                    # Node built-in test runner suites
```

At audit time, `git status` showed `main...origin/main` and only one pre-existing untracked file: `client/src/assets/models/gaming-pc.glb`. No root `.env` existed. No `server/data/` directory existed, so no live database file was present.

### 1.2 Frontend layout (`client/`)

```text
client/
├── index.html                # HTML shell, metadata, desktop GLB preload, entry scripts
├── vite.config.js            # React + Tailwind plugins, aliases, dev proxy
├── package.json              # Frontend dependencies and scripts
├── .oxlintrc.json            # Lint rules (react hooks, only-export-components)
├── components.json           # shadcn-style config; references a non-existent src/lib/utils
├── public/                   # Static favicon/icons and placeholder .gitkeep files
└── src/
    ├── main.jsx              # React root and provider composition
    ├── App.jsx               # Route table inside intro boundary + site layout
    ├── App.css               # Layout/header/hero/global page styling
    ├── index.css             # Tailwind import, design tokens, fonts, base styles
    ├── styles/ui.css         # Shared buttons, forms, panels, notices, tags
    ├── assets/
    │   ├── images/           # Logo, use-case images, agent mascot images
    │   └── models/           # 7 GLB files: 6 intro hardware models + gaming-pc.glb
    ├── components/           # Shared UI components + several page-level components
    ├── context/              # Build, Auth, Cart, Agent React contexts
    ├── data/                 # parts.json (80 parts), games.json (10 profiles), prebuilts.json
    ├── features/
    │   ├── hero/             # Desktop 3D hero visual, dotted canvas background, preload
    │   └── intro/            # One-time cinematic 3D intro
    ├── layouts/
    │   └── SiteLayout.jsx    # Shell: header, main outlet, footer, mobile tabs, cart, account, agent
    ├── lib/                  # Category metadata, validation, price input, scripted agent, scenarios
    ├── pages/                # Route-level pages
    └── services/             # catalog.js, auth.js, agent.js HTTP/data adapters
```

Important frontend entry points:

- `client/index.html:24-25` loads `client/src/features/hero/heroPreload.js` and `client/src/main.jsx`.
- `client/src/main.jsx` mounts `BrowserRouter` and wraps the app in `BuildProvider` → `AuthProvider` → `CartProvider` → `AgentProvider`.
- `client/src/App.jsx` defines all SPA routes under `EntryBoundary` and `SiteLayout`.
- `client/vite.config.js` sets `@` → `client/src`, `@shared` → `shared`, and proxies `/api` to `http://127.0.0.1:3001`.

### 1.3 Backend layout (`server/`)

```text
server/
├── package.json              # ESM package, no dependencies; dev/start = node src/app.js
└── src/
    ├── app.js                # Loads .env, starts HTTP server, logs agent mode
    ├── server.js             # Request handler, static serving, API dispatch, error handling
    ├── routes/apiRoutes.js   # Exact route table + 404/405/405-Allow handling
    ├── controllers/
    │   ├── authController.js
    │   ├── orderController.js
    │   └── agentController.js
    ├── middleware/http.js    # HttpError, cookies, JSON response, CORS, JSON body reader
    ├── services/
    │   ├── authService.js    # Password/session helpers, validation, public user shaping
    │   ├── agentService.js   # Local/AI agent orchestration + optional external provider
    │   └── localAgent.js     # Deterministic data-driven guide (905 lines)
    └── store/
        └── fileStore.js      # JSON file-backed users/sessions/orders store
```

The backend uses only Node built-ins (`node:http`, `node:crypto`, `node:fs`, etc.). It does **not** use Express, a database driver, ORM, or external server dependencies.

### 1.4 Shared, tests, configs, dependencies

- `shared/buildEngine.js` is a plain ESM module imported by both browser code (via `@shared/buildEngine.js` alias) and Node server/tests. It contains slot definitions, regex specification parsing, compatibility checks, budget recommendations, suitability assessment, and related-part grouping.
- `tests/` contains five `.test.mjs` suites: `buildEngine.test.mjs`, `localAgent.test.mjs`, `agentService.test.mjs`, `auth.test.mjs`, `server.test.mjs`.
- `scripts/dev.mjs` spawns `server/src/app.js` and `client/node_modules/vite/bin/vite.js --host 127.0.0.1` from `client/`, prefixes logs `[api]`/`[web]`, and stops the sibling process on exit/error/SIGINT/SIGTERM.
- `.env.example` documents `PORT`, `HOST`, `CORS_ORIGIN`, `FORGE_DATA_DIR`, `FORGE_COOKIE_SECURE`, `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_MS`, and `VITE_AGENT_API_URL`.
- Frontend dependencies (`client/package.json`): React 19, Vite 8, React Router 7, `lucide-react`, three/R3F/drei, `gsap`, Tailwind CSS v4 via `@tailwindcss/vite`, plus `framer-motion`, `motion`, and `@animate-ui/react`. Static analysis found **no imports** of `framer-motion`, `motion`, or `@animate-ui/react`; `gsap` is used by the intro; Tailwind is imported in `index.css` while most UI is custom CSS.
- `components.json` is a shadcn-style configuration whose `@/lib/utils` alias target does not exist in the source tree; no component was found importing that helper.

### 1.5 How frontend and backend communicate

1. In development, Vite serves the SPA at `127.0.0.1:5173` and proxies `/api/*` to `127.0.0.1:3001`.
2. In production, `server/src/server.js` serves `client/dist` static assets and the same `/api/*` routes from one Node server.
3. The browser uses `fetch` with `credentials: 'include'` in `client/src/services/auth.js` for auth/orders and `client/src/services/agent.js` for the agent. Session identity travels in the `forge_session` cookie.
4. Catalog, profiles, builds, recommendations, compatibility evaluation, cart, and saved build are **not** fetched from an API. They are computed in the browser from bundled JSON and `shared/buildEngine.js`.
5. The optional external AI provider is called only from the server (`server/src/services/agentService.js`), never directly from the browser.

---

## 2. Frontend Architecture

### 2.1 Framework, entry point, routing

- **Framework:** React `^19.3.1` with `StrictMode`, function components and hooks.
- **Router:** `react-router-dom ^7.18.7` using `BrowserRouter`, `Routes`, `Route`, `Outlet`, `Navigate`.
- **Entry:** `client/src/main.jsx` renders `<App />` inside `BuildProvider`, `AuthProvider`, `CartProvider`, and `AgentProvider`.
- **Layout wrapper:** `EntryBoundary` (`client/src/features/intro/EntryBoundary.jsx`) decides whether to show the one-time intro on `/` or render the routed shell plus reveal curtain. `SiteLayout` renders:
  - skip link to `#main-content`;
  - `ScrollManager`;
  - `SiteHeader`;
  - `<main id="main-content">` with the active route outlet;
  - `Footer`;
  - `MobileTabBar`;
  - `CartDrawer`;
  - `AccountModal`;
  - `AIAgentWidget`.

Routes from `client/src/App.jsx`:

| Path | Component | Notes |
|---|---|---|
| `/` | `HomePage` | Hero, paths, featured, use-case carousel, ready-made builds, how-it-works |
| `/products` | `ComponentsPage` | Full catalog |
| `/products/category/:categorySlug` | `ComponentsPage` | Category-filtered catalog |
| `/products/part/:partId` | `ComponentDetailPage` | Specs, compatibility, related parts |
| `/builder` | `BuilderPage` | 8-slot PC builder |
| `/budget` | `BudgetPage` | Budget planner |
| `/games` | `GamesPage` wrapped in `GamesGate` | Gated by complete 8-part build |
| `/games/:profileId` | `GameDetailPage` wrapped in `GamesGate` | Gated profile detail |
| `/builds` | `SampleBuildsPage` | Generated sample builds |
| `/checkout` | `CheckoutPage` | Cart review, auth gate, delivery, order |
| `/cart` | `Navigate to="/"` | Legacy redirect |
| `*` | `NotFoundPage` | 404 |

### 2.2 Global state and data flow

- **`BuildContext`** (`client/src/context/BuildContext.jsx`)
  - Stores selected part IDs per slot; persists to `localStorage` key `forge.build.v1`.
  - `normalizeSelected` validates catalog part IDs and slot keys on load.
  - Computes `selectedParts`, `evaluation = checkBuild(selected)` live, and exposes `setSlot`, `addPart`, `removeSlot`, `clearBuild`, `loadBuild`, `loadFromArray`, `isSelected`.
  - Browser-only; no server sync.
- **`AuthContext`** (`client/src/context/AuthContext.jsx`)
  - Calls `GET /api/auth/me` on mount with an `AbortController`; stores `user`, loading status, boot error, and modal state (`accountOpen`, `authView`).
  - Exposes `login`, `register`, `logout`, `updateProfile`, `refreshUser`, `openAuth`, `openAccount`, `closeAccount`, `applyUser`.
- **`CartContext`** (`client/src/context/CartContext.jsx`)
  - Persists cart entries to `localStorage` key `forge.cart.v1`; entries store part IDs/build part IDs and quantities, not prices.
  - Prices are derived live from the bundled catalog (`getPartsSync()`), so catalog changes after a refresh reprice stored entries.
  - `addBuildToCart` accepts only an 8-part valid, complete build (`checkBuild(selected).complete`); exposes drawer open/close and totals.
  - Cart is local-only and not associated with the signed-in account.
- **`AgentContext`** (`client/src/context/AgentContext.jsx`)
  - Keeps chat history in localStorage under `forge.agent.history.v1` (max 60 messages); stores messages, mode, actions, suggestions, revealing/typewriter state, errors.
  - `submitMessage` sends the last 16 messages plus serialized page context and a build summary from `buildContextSummary(evaluation)`.
  - The route-level `usePageContext` hook lets pages advertise labels, budget, use case, suggestions, and sample summaries.
- **Local helpers:** `catalogMeta.js` (8 fixed category definitions/icons/slugs), `validate.js` (client mirror of auth/delivery validation), `priceInput.js`, `sampleScenarios.js`, `scriptedAgent.js`.

### 2.3 API communication

- `client/src/services/auth.js` defines `API_BASE = (VITE_AGENT_API_URL || '').replace(/\/$/, '')`, so the same base URL variable controls both auth/orders and agent requests.
- `request()` uses `fetch` with `credentials: 'include'`, JSON body serialization, JSON parsing, network-error wrapping as `AuthServiceError` (`offline`), and non-2xx error propagation with `code`/`fields`.
- Exposed methods: `me`, `register`, `login`, `logout`, `updateProfile`, `forgotPassword`, `createOrder`, `listOrders`. `listOrders` exists but no UI component currently calls it.
- `client/src/services/agent.js` calls `/api/agent/status` and `/api/agent/chat`, applies a 45-second timeout, and falls back to the browser-scripted guide on network failure/timeout/5xx/malformed response. Observed risk: on a 4xx response whose `error` is an object, the client constructs an error using `data?.error`, which can produce `[object Object]` as a message; this needs verification in a live 4xx scenario.
- `client/src/services/catalog.js` is synchronous/static: imports `parts.json`, `games.json`, `prebuilts.json`; `getDemoParts()` resolves the bundled array asynchronously; `getPrebuiltsSync()` is exported but has no identified UI consumer.

### 2.4 Major pages and components

- **`HomePage.jsx`** — Hero (`HomeHero` inline/layout CSS in `App.css`), lazy desktop `HeroPCVisual`, `HeroDottedBackground`, primary CTA to `/builder`, then `HomePaths`, `HomeFeatured` (from `HomeDiscover.jsx`), `UseCaseSlider`, `ReadyMadeBuilds`, `HowItWorks`, `CustomerConfidence`.
- **`ComponentsPage.jsx`** (in `components/`) — catalog loader, category strip/route sync, search, manufacturer/price filters, sort via portal `SelectMenu`, cards, invalid-category state. It contains duplicate catalog-loading code (`loadCatalog` plus an effect) and render-phase state updates for `categoryKey`; all filtering is client-side with no pagination.
- **`ComponentDetailPage.jsx`** — displays part specs, compatibility against current build, related compatible groups from `getRelatedGroups`, and actions to add to build/cart.
- **`BuilderPage.jsx`** — eight slot cards, `PartPickerModal`, `CompatibilityPanel`, quick-start plan from `generateRecommendations(getPartsSync(), { budget: 1200, useCase: 'gaming' })`, totals/metrics, load/remove/change actions, mobile builder bar. It permits picking a part that produces compatibility errors (errors are flagged, not blocked).
- **`BudgetPage.jsx`** — budget and use-case selection, presets, three strategies, dynamic minimum budget, URL query synchronization, live generated plans. Requires a valid budget and use case.
- **`GamesPage.jsx` / `GameDetailPage.jsx`** — search/filter/sort profiles; compare saved build metrics against planning targets. `GamesGate` checks only `evaluation.complete` (not `evaluation.compatible`) before unlocking.
- **`SampleBuildsPage.jsx`** — generated scenarios using `sampleScenarios.js`, load-into-builder actions.
- **`CheckoutPage.jsx`** — cart summary, auth gate (login/register beside checkout), delivery profile prefill, separate gift recipient fields, `saveToProfile` option, order submission, confirmation. Build cart lines are sent to the API as only `{ kind: 'build', partIds }`; custom frontend cart names/strategies are not sent, so the server records default labels.
- **Shared components:** `SiteHeader` (Account, Cart, IRIS orb menu), `MobileTabBar` (≤900px), `CartDrawer`, `AccountModal`, `AuthPanel`, `AddressFields`, `PartCard`, `PartVisual` (icon-based illustration, no product photography), `SelectMenu`, `ConfirmDialog`, `FormField`, `PageHeader`, `ScrollManager`, `Footer`, `CompatibilityPanel`, `BuildRecommendationCard`, `PartPickerModal`, `AIAgentWidget`.

### 2.5 Responsive behavior (from CSS/media queries)

- Desktop hero: `(min-width: 1025px)` gating for `HeroPCVisual` in JS and CSS; compact callout styles at `1025–1279px`.
- Dotted hero ambient mode: `(max-width: 1024px)` in `HeroDottedBackground.jsx`; static under `prefers-reduced-motion`.
- Mobile shell: `MobileTabBar` and tab bar show at `max-width: 900px`; header/menu adjusted at `900px`.
- Hero typography/actions: breakpoints at `680px`, `390px`; additional responsive rules across `App.css`.
- Catalog/cards: desktop cards `min-width: 1025px`, tablet `max-width: 1024px`, phone `max-width: 620px`.
- Builder: `1020px`, `721–1024px` fixed slot cards, `720px`, `900px`, `380px`.
- Use-case carousel: marquee above `1024px`, native scroll-snap carousel at `≤1024px`, reduced-motion disable.
- Many component CSS files include `prefers-reduced-motion: reduce` handling.
- **Needs Verification:** Actual visual/responsive behavior at each viewport was not re-executed in a browser for this audit.

---

## 3. Backend Architecture

### 3.1 Runtime and initialization

- Runtime: Node.js ESM (`"type": "module"`), no server dependencies.
- `server/src/app.js`:
  - Attempts `process.loadEnvFile()` for root `.env` if present.
  - `startServer({ env, distDir })` reads `PORT` (default `3001`) and `HOST` (default `127.0.0.1`), creates the server via `createForgeServer`, logs the URL and `getAgentStatus(env).mode`, and installs SIGINT/SIGTERM shutdown handlers.
  - Exports `createForgeServer` and `startServer`; auto-starts when run directly.
- `server/src/server.js`:
  - `createForgeServer({ distDir, env })` resolves the data dir and creates a file store.
  - Request handler wraps all work in try/catch; handles CORS preflight, API routing, static serving, and structured errors.
  - `DEFAULT_DIST_DIR` is `../../client/dist` relative to the server module.
  - Static server:
    - GET/HEAD only (405 otherwise).
    - Rejects malformed URIs and NUL bytes (400).
    - Resolves paths with containment checks inside `dist` (does not serve outside).
    - Serves `assets/*` with `Cache-Control: public, max-age=31536000, immutable`; HTML/other with `no-cache`.
    - Returns 404 for missing files with extensions (e.g., missing `/assets/...`), SPA fallback to `index.html` for extensionless routes, and 503 with build instructions if `client/dist/index.html` is missing.
    - `sendText` uses `no-store`; files stream via `createReadStream` with MIME map including GLB/GLTF/Was textures/fonts.
  - Error behavior: known `HttpError` gets JSON `{ error: { code, message, fields? } }` with status; unknown errors are logged and return generic 500 unless headers were already sent.

### 3.2 HTTP handling, routing, controllers

`server/src/middleware/http.js` provides:

- `HttpError(status, code, message, fields)`.
- `readJsonBody(req, limitBytes = 64 * 1024)`: empty body → `{}`; oversized → 413 `payload_too_large`; malformed → 400 `invalid_json`; stream errors → 400 `request_error`.
- `sendJson`: JSON body with `Cache-Control: no-store` plus optional headers.
- Cookie parsing/serialization: `Path=/; HttpOnly; SameSite=Lax`, optional `Max-Age`, optional `Secure`.
- `applyCors`: if no `Origin`, no CORS headers. Allowed origins come from `CORS_ORIGIN` (comma-separated, supports `*`) or default dev origins `http://127.0.0.1:5173`, `http://localhost:5173`, `http://127.0.0.1:4173`, `http://localhost:4173`. Sets `Access-Control-Allow-Origin`, `Allow-Credentials: true`, `Allow-Methods: GET,POST,PUT,OPTIONS`, `Allow-Headers: Content-Type`, `Vary: Origin`.

`server/src/routes/apiRoutes.js` route table:

| Method | Path | Handler | Purpose |
|---|---|---|---|
| GET | `/api/health` | `handleHealth` | `{ status: 'ok', service: 'forge-api', uptimeSeconds, timestamp }` |
| GET | `/api/agent/status` | `handleAgentStatus` | Agent mode/config/capabilities/disclaimer |
| POST | `/api/agent/chat` | `handleAgentChat` | Chat reply from local guide or AI provider |
| POST | `/api/auth/register` | `handleRegister` | Create account + session cookie |
| POST | `/api/auth/login` | `handleLogin` | Authenticate + session cookie |
| POST | `/api/auth/logout` | `handleLogout` | Delete session + clear cookie |
| GET | `/api/auth/me` | `handleMe` | Current public user or `null` |
| PUT | `/api/auth/profile` | `handleUpdateProfile` | Update saved delivery details |
| POST | `/api/auth/forgot-password` | `handleForgotPassword` | Always 501 until reset flow exists |
| GET | `/api/orders` | `handleListOrders` | Authenticated user's orders, newest first |
| POST | `/api/orders` | `handleCreateOrder` | Create recorded COD order |

Routing behavior: `HEAD` resolves to `GET`; unknown `/api/*` → 404 JSON; known path with wrong method → 405 JSON plus `Allow` header. There are **no** product/catalog, cart, admin, saved-build, order-detail, order-status, payment, or account-management endpoints.

### 3.3 Request lifecycle

Example `POST /api/orders`:

1. `server.js` request handler runs CORS/origin handling and identifies `/api`.
2. `resolveApiRoute` finds the exact method/path and invokes `handleCreateOrder`.
3. `orderController.handleCreateOrder`:
   - calls `requireUser` (reads `forge_session` cookie, finds session, validates expiry, resolves user);
   - reads JSON body (64 KB cap);
   - defaults payment method to `pay_on_delivery`; validates payment method against `['pay_on_delivery']`;
   - validates delivery via `validateDelivery` (returns recipient/delivery fields, drops email);
   - `resolveItems`:
     - each line max 40 total lines; kind `part` or `build`;
     - `part`: catalog lookup + integer quantity 1–10 + `parsePrice`;
     - `build`: exactly 8 `partIds`, each resolved and slot-mapped, `checkBuild(selected)` must be `complete && compatible`; builds item with default labels/name;
     - totals all line totals into subtotal; build counts as one item;
   - generates reference `FRG-<8 uppercase hex>` and order object with UUID, userId, items, itemCount, subtotal, delivery snapshot, paymentMethod, fixed status `'recorded'`, createdAt;
   - persists via `store.createOrder(order)`;
   - if `saveToProfile === true`, updates account delivery fields and returns updated public user;
   - returns `201 { order: publicOrder, user }`, with `publicOrder` omitting `userId`.
4. Response is serialized by `sendJson`; errors become JSON error envelopes.

Example `POST /api/agent/chat`:

1. Route resolves to `handleAgentChat`; `validateChatPayload` enforces body object, non-empty message array, filters to user/assistant strings, truncates each message to 4000 chars, keeps last 16, requires the last message to be from the user; sanitizes page context and build context (items max 12, issues max 12, allowed fields, severities).
2. Calls `generateAgentReply(payload)`.
3. `agentService` builds local guide reply first; if `AI_API_KEY` is configured, attempts server-side OpenAI-compatible `/chat/completions` with timeout and defaults; on success parses/validates JSON `{ reply, actions, suggestions }`; on failure falls back to local reply with a note and `mode: 'local'`.
4. Returns JSON response with `{ reply, mode, actions, suggestions }`.

### 3.4 Implemented vs incomplete backend features

Implemented:

- Health endpoint.
- Cookie session auth: register/login/logout/me/profile.
- Deterministic local agent + optional external AI proxy with fallback.
- Order creation with server-side repricing and build validation; order listing per authenticated user.
- File-backed persistence for users/sessions/orders.
- Static SPA production serving, MIME types, safe caching, traversal protection, SPA fallback.
- CORS allowlist, JSON body size cap, structured errors.

Incomplete or absent:

- Password reset returns 501; no email sending/verification.
- No product/catalog API, admin API, or write endpoints for catalog data.
- No server-side cart or saved-build persistence.
- No payment processing, order status transitions, cancellation, order detail endpoint, admin order management, or pagination.
- No rate limiting, request logging/observability, security headers, database transactions/migrations.
- `handleAgentStatus` and `handleAgentChat` call services without passing the `env` object injected into `createForgeServer`; they rely on `process.env`. Production `.env` loading populates `process.env`, but tests/custom server creation that inject `env` only would not affect agent configuration through controller calls. This is a testability/config nuance rather than a confirmed production failure.

---

## 4. Database and Data Storage

### 4.1 Technology and location

- Storage technology: a single JSON file managed by `server/src/store/fileStore.js`.
- Default data directory: `server/data` (resolved via `resolveDataDir(env)`; override with `FORGE_DATA_DIR`).
- Data file: `forge-db.json` inside that directory. The directory/file is created lazily on first write.
- At audit time `server/data/` did not exist and no database existed on disk. `server/data/` is in `.gitignore`.
- On read/Create, `load()` initializes an in-memory cache `{ users: [], sessions: [], orders: [] }`; parse errors are caught and silently reset to the empty database.

### 4.2 Structure and persistence

Top-level JSON groups: `users`, `sessions`, `orders`.

- **User record** (created by `handleRegister`): `id` (UUID), `fullName`, normalized lower-case `email`, `phone`, `country`, `city`, `areaCode`, `address`, `passwordHash`, `passwordSalt`, `createdAt`. No email verification, roles, or account status fields.
- **Session record** (created by `createSessionCookie`): `tokenHash` (SHA-256 of random token), `userId`, `createdAt`, `expiresAt` (30 days). Expired sessions are pruned on `createSession` and `findSession`; pruning writes to disk.
- **Order record** (created by `handleCreateOrder`): `id` (UUID), `ref` (`FRG-XXXXXXXX`), `userId`, `items` (part or build line items with resolved catalog names/prices; build line includes 8 parts), `itemCount`, `subtotal`, `delivery` snapshot, `paymentMethod` (`pay_on_delivery`), `status` (`recorded`), `createdAt`. Public responses omit `userId`.

CRUD operations in `fileStore.js`:

- Read: `findUserById`, `findUserByEmail`, `findSession`, `listOrdersByUser`.
- Create: `createUser`, `createSession`, `createOrder`.
- Update: `updateUser` (mutates and saves), session pruning during lookup.
- Delete: `deleteSession` (logout); there is no user/order delete API.

Persistence mechanics:

- Synchronous in-memory mutation followed by `save()`.
- `save()` creates the directory recursively, writes `${file}.${process.pid}.tmp`, then `renameSync` to replace the database file. This gives atomic replacement within one process/filesystem under normal conditions.
- No file locking, transaction boundaries, schema version, migration system, validation on load, backup, or corruption recovery beyond silent reset.

### 4.3 Limitations and risks

- Each server process has its own in-memory cache; multiple processes or instances will overwrite each other's changes (last-write-wins). Temp filename is per PID, not per store instance.
- All reads/writes are blocking synchronous filesystem operations, which can delay the event loop.
- Corrupt or manually malformed JSON resets the store to empty, risking apparent data loss and enabling silent account/order replacement.
- Persistent JSON contains personal delivery data and password hashes/salts; no encryption at rest, file permission hardening, or retention policy.
- No order update/delete, status history, or query indexes/pagination; `listOrdersByUser` filters in memory and sorts by `createdAt`.
- No concurrency-safe sequence/ref uniqueness guarantee; order ref is random 4-byte hex.

### 4.4 Where product/component data lives

- Product/component data is **not** in the backend database.
- Primary catalog: bundled frontend static JSON `client/src/data/parts.json` (80 parts), plus `client/src/data/games.json` (10 profiles). `client/src/data/prebuilts.json` is imported by `client/src/services/catalog.js` but no active UI usage was found.
- Backend controllers/services read the same files directly from disk:
  - `server/src/controllers/orderController.js` reads `client/src/data/parts.json` (cached) for price/part validation.
  - `server/src/services/agentService.js` and `server/src/services/localAgent.js` read `parts.json` and `games.json` for prompts/answers.
- Therefore, there is no database-backed product catalog, no admin/product management system, and no API to add/edit/delete products. Editing the JSON files is the only current way to change the catalog.

---

## 5. Authentication and Account System

### 5.1 Implemented flow

- **Registration:** `POST /api/auth/register` → `validateRegistration` validates full name (2–120), email format/max 254, phone pattern/length, country/city (2–80), area code, address (8–300), password (8–128 with at least one letter and digit) and confirmation match. Duplicate email returns 409 `email_taken`. Creates UUID user with lower-case trimmed email, hashes password with `scryptSync`, 16-byte random salt, 64-byte key, stores salt+hash, creates session, sets `forge_session` cookie, returns 201 `{ user: publicUser }`.
- **Login:** `POST /api/auth/login` → `validateLogin`, finds user by normalized email, verifies password with `scryptSync` + `crypto.timingSafeEqual`; failure returns generic 401 `invalid_credentials` ("Incorrect email or password."). Success creates a new session token and cookie.
- **Logout:** `POST /api/auth/logout` → deletes current session token hash from store, clears cookie with `Max-Age=0`, returns `{ ok: true }`.
- **Session management:** `SESSION_COOKIE = 'forge_session'`, TTL 30 days. Token is 32 random bytes hex sent to browser; disk stores only SHA-256 hash. Cookie flags: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age`, `Secure` when `FORGE_COOKIE_SECURE=true` or `x-forwarded-proto: https`. `readSession` hashes the cookie, looks it up, prunes expired sessions, and returns user + token hash.
- **Authentication checks:** `requireUser` in `authController.js` returns 401 `unauthenticated` if no valid session; used by profile update, order list, and order creation. `/api/auth/me` returns 200 with `user: null` when anonymous.
- **Profile updates:** `PUT /api/auth/profile` requires auth; `validateProfileUpdate` validates delivery fields and ignores submitted email; updates user fields and returns public user. Password/email/password-change are not editable here.
- **Address management:** one delivery address stored on the user record. Registration/checkout/profile update populate it. Checkout supports a distinct gift delivery snapshot; `saveToProfile` controls whether that snapshot overwrites the saved account delivery details.
- **Forgot password:** `POST /api/auth/forgot-password` validates email format, then always throws `HttpError(501, 'password_reset_unavailable', 'Password reset by email is not configured on this server yet. Contact the site administrator to regain access to your account.')`. UI displays this message; no reset token/email exists.
- **Persistence:** users and sessions live in `forge-db.json`; tests verify accounts/orders persist across server restarts.

### 5.2 Security observations

- Password hashing uses `scryptSync` with per-user salt and constant-time comparison; public user shaping (`publicUser`) omits hashes/salts. Registration/login responses and tests confirm secrets are not returned.
- Cookie defaults are sensible for local HTTP (`HttpOnly`, `SameSite=Lax`), but `Secure` is off unless configured or behind trusted proxy header; production HTTPS configuration is required and deployment trust of `x-forwarded-proto` is **Needs Verification**.
- No login/register rate limiting or lockout; no password reset/email verification; no session rotation/revocation list beyond expiry/logout; old sessions remain valid after a new login until expiry.
- CSRF tokens are absent; `SameSite=Lax` mitigates cross-site form requests for most cases but should be reviewed alongside cookie domain/subdomain deployment (**Needs Verification**).
- File-backed session/user data has the reliability and at-rest privacy limitations described in section 4.

---

## 6. Product and Component Catalog

### 6.1 Current source and categories

- Source: `client/src/data/parts.json` (722 lines, ~18 KB), bundled into both the SPA and read by server controllers/services.
- 80 parts total: **8 categories × 10 parts each**:
  1. Processor
  2. Motherboard
  3. CPU Cooler
  4. Memory
  5. Graphics card
  6. Storage
  7. Power supply
  8. Computer case
- Category metadata (names, URL slugs, icons, blurbs) is hardcoded separately in `client/src/lib/catalogMeta.js`; `shared/buildEngine.js` also maps category names to slots.

### 6.2 Product data structure

Each part has fields:

```json
{
  "id": "cpu-02",
  "category": "Processor",
  "mark": "...",
  "name": "...",
  "price": "$79",
  "specs": "free-text specification string",
  "manufacturer": "..."
}
```

- **Identifiers:** human-readable slug-like IDs such as `cpu-01`…`cpu-10`, `gpu-01`…, `motherboard-01`…, etc.
- **Pricing:** `price` is a formatted USD string like `"$79"` or `"$1,299"`; `parsePrice` converts it to a number. There are no currency, tax, MSRP, stock, or live pricing fields.
- **Specifications:** only free-text `specs` strings. Examples: `"8 cores / 16 threads / up to 5.0 GHz / AM5 socket"`, `"ATX / B650 / DDR5 / AM5 socket / ..."`; attributes are extracted by regex in `shared/buildEngine.js`.
- **Brands/manufacturers:** `manufacturer` values in the catalog are fictional/demo brands (Forge, Northstar, Signal Works). `manufacturerOf` also falls back to `product.brand`.
- **Images:** there are **no per-product image fields or product photos**. `PartVisual.jsx` renders a generated category icon/illustration card. Shared use-case/hero/brand imagery lives in `client/src/assets/images/`.
- **Missing structured fields:** no dimensions/GPU length, cooler height, PSU connectors/cable list, motherboard M.2/SATA port counts, RAM slot count/max capacity, exact LGA socket (LGA boards use generic `LGA`), TDP/power draw, stock, SKU, release date, ratings, or vendor URLs.

### 6.3 Display, selection, and storage in builds

- `ComponentsPage` displays a responsive card grid (detailed desktop, tablet summary, compact phone) with search/filter/sort and adds parts to build or cart.
- `ComponentDetailPage` shows free-text specs and engine-derived compatibility/related parts.
- `PartPickerModal` lets users pick a slot-compatible category part; selections update `BuildContext` and save IDs to `localStorage` (`forge.build.v1`).
- `CartContext` saves part IDs/build part IDs + quantities to `forge.cart.v1`; prices derive from the bundled catalog.
- Server orders resolve submitted part IDs against the same JSON file; there is no database product reference.

### 6.4 Admin/product management and API status

- No admin UI, roles, product management routes, or write API exist.
- Product data cannot currently be created, edited, or deleted through an API; it is edited in JSON and redeployed.
- No import/validation pipeline exists. The future catalog requirement (import from external sources/APIs, validate, store in own database) is entirely unimplemented.

### 6.5 What is required for a scalable, database-driven catalog

1. Define a normalized catalog schema (parts, categories, manufacturers, attributes/specs, prices, media, sources, import batches, audit fields, soft-delete/status).
2. Add server-side catalog repository/service and public read APIs (`GET /api/categories`, `GET /api/parts`, `GET /api/parts/:id`, filtering/pagination), plus admin-protected write/import endpoints.
3. Seed the existing 80 parts into the database via a migration/import script, keeping deterministic IDs for existing localStorage cart/build compatibility.
4. Make the frontend catalog asynchronous (`client/src/services/catalog.js`, contexts/cart/build normalization, pages/components) with loading/error/not-found states, instead of module-level `getPartsSync()` assumptions.
5. Move server consumers (`orderController`, `agentService`, `localAgent`) from file reads to catalog service/database; avoid duplicated hardcoded facts such as “80 parts”.
6. Introduce attribute validation and a source/provenance model for external imports (dedupe by source SKU/GTIN, price timestamps, conflict handling, review queue).
7. Replace regex extraction with typed specs where possible while retaining safe fallbacks; version compatibility rules against attribute schema changes.

---

## 7. PC Compatibility Engine

### 7.1 Location and mechanics

- File: `shared/buildEngine.js` (727 lines), imported by frontend and backend.
- Trigger points:
  - `BuildContext.jsx` computes `evaluation = checkBuild(selected)` live on every selection/change.
  - `BuilderPage` renders `CompatibilityPanel` and gates add-to-cart on complete + compatible.
  - `ComponentDetailPage` and `localAgent` run checks against saved/current builds.
  - `PartPickerModal` shows compatibility implications while selecting.
  - `orderController.js` re-runs `checkBuild(selected)` server-side on build order lines and rejects unless complete + compatible.
- Components compared: the 8 required slots (`cpu`, `motherboard`, `cooler`, `memory`, `gpu`, `storage`, `psu`, `case`) mapped from category names.
- Parsing (`parsePart`, cached via `WeakMap`) extracts from free-text specs using regex:
  - `slot`, `sockets` (`AM5` or `LGA[digits]`), `socket = sockets[0]`, `formFactor`, `supportedFormFactors`;
  - `memoryType` (`DDR4`/`DDR5`; AM5 motherboard implies `DDR5`);
  - `cpuCores`, `vramGB`, `ramGB`, `storageGB`, `watts`, `radiatorMM`, `coolerHeightMM`, `radiatorMaxMM`.
- `FORM_FACTOR_SUPPORT`: E-ATX supports E-ATX/ATX/Micro-ATX/Mini-ITX; ATX supports ATX/Micro-ATX/Mini-ITX; Micro-ATX supports Micro-ATX/Mini-ITX; Mini-ITX supports Mini-ITX.
- Socket matching (`isSocketMatch`/`socketsMatch`): exact socket match, plus generic `LGA` treated as wildcard match for any `LGA*` socket.
- `checkBuild(selected)` returns:
  - `items`, `parsed`, `issues` sorted error → warning → info;
  - `errors`, `warnings`, `infos`, `missingSlots`;
  - `complete` (all 8 required slots), `compatible` (`errors.length === 0`), `total`;
  - `metrics`: `cpuCores`, `gpuVramGB`, `ramGB`, `storageGB`, `psuWatts`.
- Errors are generated as structured issues with severity/code/title/detail; displayed in `CompatibilityPanel`, detail pages, builder, and agent replies.

### 7.2 A. Currently implemented compatibility checks

1. **Completeness warning** (`missing-parts`): lists unfilled required slots. `complete` is false, but `compatible` can still be true.
2. **CPU ↔ motherboard socket** (`cpu-motherboard-socket`, error): only when both parsed CPU socket and motherboard socket are present; compares via socket match (AM5 vs AM5; generic LGA wildcard behavior).
3. **CPU cooler ↔ CPU socket mounting** (`cooler-socket`, error; `cooler-socket-unknown`, warning): cooler must list CPU socket support; if cooler lists no socket, warns instead of errors.
4. **Motherboard form factor ↔ case support** (`motherboard-case-form-factor`, error): board form factor must be in the case's supported hierarchy when both are parsed.
5. **Memory generation ↔ motherboard** (`memory-type`, error; `memory-type-unknown`, warning): if memory has DDR4/DDR5, it must match board memory type; AM5 motherboard is treated as DDR5; board with unknown memory type warns.
6. **Radiator clearance warning** (`radiator-clearance`, warning): only when cooler lists radiator size and case does not list radiator support. It warns that clearance is unconfirmed.
7. **Data limits disclosure** (`data-limits`, info): when any part is selected, discloses that GPU length, air-cooler height, case fan support, and power draw are not calculated.

### 7.3 B. Missing compatibility checks

- **GPU physical clearance vs case length** — not implemented (catalog lacks GPU length/case max GPU length; no comparison).
- **CPU air cooler height vs case clearance** — `coolerHeightMM` is parsed for metrics/display context but never compared to a case maximum; error/warning not generated.
- **Liquid radiator size vs case maximum** — not implemented as a comparison. The current check only warns when the case lists no radiator support; if both cooler radiator and case radiator max are present, an oversized radiator (e.g., 360 mm in a 240 mm-limited case) is **not flagged**. There is also no per-position/mounting compatibility or fan+radiator thickness check.
- **Case fan support** — not implemented (disclosed as uncalculated).
- **PSU wattage vs estimated system load** — `psuWatts` is shown as a metric, but there is no TDP/power-draw model or wattage adequacy rule.
- **PSU connectors** — no EPS/PCIe/12VHPWR connector data or checks.
- **Storage interface and motherboard slots** — `storageGB` is parsed, but NVMe/SATA/HDD interface compatibility, M.2/SATA port availability/count, and physical bay/form factor (2.5"/3.5"/M.2) are not checked.
- **BIOS/chipset compatibility** — no chipset/BIOS version/vendor/CPU generation checks; LGA boards use generic `LGA`, so exact LGA1700 vs LGA1851 matching is not enforced (generic wildcard currently treats them as matching).
- **RAM slot count, capacity, speed profile** — only DDR generation is considered; DIMM count, max capacity, channel population, and memory kit module count are not checked.
- **CPU cooler TDP/thermal capacity and clearance to RAM/video card** — not checked.
- **Motherboard physical dimensions beyond form factor** (e.g., proprietary/E-ATX variants) — not checked.
- **Multi-storage / multiple GPU / expansion slots / case radiator positions** — not supported by current single-slot build model.
- **Recommendation-time memory-type validation** — `generateRecommendations` filters base candidates by CPU socket, cooler socket, and form factor, but base option selection does not call `checkBuild` or verify memory-type compatibility at that step; only final candidate filtering (`isCandidateCompatible`) checks errors. Current catalog is nearly uniform DDR5/AM5, masking this for existing data; it is a scaling risk.

### 7.4 Scaling the compatibility engine

To handle a much larger external catalog, the engine should:
- migrate from regex-over-free-text to structured, validated attributes for every compatibility dimension (socket, form factor, memory type, dimensions, connectors, power, interfaces, slots);
- keep explicit provenance/confidence for parsed vs. imported attributes and emit “unknown/needs verification” warnings rather than silent passes;
- model rules as data-driven constraints over typed attributes with rule/version metadata and tests;
- distinguish hard incompatibilities, conditional compatibility, and missing-data warnings;
- support multi-item slots (multiple drives, fans, memory kits) and derived metrics (power budget, clearance margins);
- expose the same rule engine server-side for order validation and catalog import validation.

---

## 8. Build Configuration and Cart

- **Selection:** `BuilderPage` renders 8 fixed slot cards; `PartPickerModal` lists matching-category parts. Loading a recommendation/sample fills all slots via `BuildContext.loadBuild`/`loadFromArray`. `BuildContext` normalizes IDs against the bundled catalog.
- **Storage:** build is stored only as selected part IDs in `localStorage['forge.build.v1']`; auto-saves on every change; not synced to account/server.
- **Pricing:** displayed component prices come from `parsePrice(part.price)` against the bundled catalog; `checkBuild` sums selected part prices into `total`. There are no charges for labor/shipping/tax.
- **Compatibility effect:** `evaluation` updates live; `CompatibilityPanel` lists issues and metrics. Choosing an incompatible part is allowed in the builder (it remains selected and flagged); adding a *build* to cart requires `evaluation.complete && evaluation.compatible`.
- **Add build to cart:** `CartContext.addBuildToCart` validates all 8 IDs and completeness, stores a build entry with part IDs only, and derives price/specs from the live catalog. Adding a part to cart stores `{ kind: 'part', partId, qty }` with max quantity 10.
- **Cart display:** `CartDrawer` shows item visuals, names, specs, unit/line prices, quantity controls, remove, subtotal, item count, clear-cart confirmation, focus/scroll handling. It opens only via explicit cart controls, not silently on add.
- **Persistence:** cart survives refresh/route changes via `localStorage['forge.cart.v1']`. It is device/browser-local, is **not** linked to an authenticated user, and does not sync across devices.
- **Update/remove:** quantity updates/decrements (decrement below 1 removes line in the drawer), line removal, clear cart; build lines are not individually editable in the cart (reconfigure in Builder).
- **Limitations:** no server cart, no stock/price refresh from server, no inventory reservation, no saved-build persistence, custom build names/strategy labels are not sent to checkout/order API, cart merging on login is not implemented, and stale catalog IDs after future catalog edits would be dropped/rejected.

---

## 9. Orders and Checkout

### 9.1 Checkout flow

1. User clicks **Proceed to checkout** from `CartDrawer`, navigating to `/checkout`.
2. If not signed in, `CheckoutPage` shows `AuthPanel` (login/register) beside the order summary. The cart stays in localStorage; after auth, checkout resumes.
3. Signed-in user reviews cart lines, subtotal, total due; delivery form is prefilled from the account profile (`fullName`, `phone`, `country`, `city`, `areaCode`, `address`). Guest/gift recipient fields are separate; editing does not overwrite the account unless **“Also save this recipient and address to my account”** (`saveToProfile`) is checked.
4. Submitting calls `authApi.createOrder({ items, delivery, paymentMethod: 'pay_on_delivery', saveToProfile })` via `POST /api/orders`.
   - Parts are sent as `{ kind: 'part', partId, qty }`.
   - Builds are sent as `{ kind: 'build', partIds }` — the frontend’s custom build name/use case/strategy labels are not included.
5. Server recomputes prices and validates catalog part IDs, quantities, build completeness/compatibility, payment method, and delivery fields; creates the order with status `recorded`; optionally updates saved profile delivery details; returns the placed order and user.
6. Confirmation view (`OrderConfirmation`) displays the order reference/summary; cart is cleared client-side after successful order (**Needs Verification** exact clearing placement, as it is implemented in the page component inspected earlier).

### 9.2 Required customer information

- Delivery snapshot: recipient name, phone, country, city, area code, address (validated by `validateDelivery`; email is not part of the order delivery validation and profile email is ignored when submitting delivery).
- Account required for order creation (`requireUser`).
- Payment method: only `pay_on_delivery` accepted; other values return 400 `invalid_payment_method`.

### 9.3 Storage, retrieval, payment, status

- **Order storage:** `forge-db.json` → `orders` array; order includes item snapshots and delivery snapshot; `publicOrder` omits `userId`.
- **Order retrieval:** `GET /api/orders` requires auth, returns current user's orders sorted newest first. No single-order endpoint.
- **Order history UI:** none found. `authApi.listOrders` exists in `client/src/services/auth.js` but is unused by any component/screen. Confirmation shows only the just-placed order.
- **Payment:** no card/online payment integration, checkout, webhook, or payment status. COD is a recorded label only; no fulfillment/payment state machine.
- **Status handling:** `status` is always `'recorded'`; no endpoint/UI to update, cancel, or fulfill orders. No admin order management.
- **Referencing:** order `ref` is `FRG-` plus 8 random uppercase hex characters.
- **Missing functionality:** online payment, order detail/history page, status updates/cancellation, email notifications, shipping/tax calculation, coupon/promotions, inventory checks, idempotency keys, server draft cart, build label preservation.

---

## 10. AI Agent

### 10.1 Architecture and integration

There are two local reply engines and one optional external provider path:

1. **Server local guide (default):** `server/src/services/localAgent.js` (`buildLocalAgentReply`) — deterministic, data-driven regex/intent guide using `shared/buildEngine.js`, bundled `parts.json`/`games.json`, and the sanitized page/build context.
2. **Browser scripted fallback:** `client/src/lib/scriptedAgent.js` — simpler demo replies used by `client/src/services/agent.js` only when the API is unreachable, returns 5xx, times out, or returns malformed data.
3. **Optional external AI (server-only):** `server/src/services/agentService.js` (`generateAgentReply`). If `AI_API_KEY` is set in server process env, it POSTs to `${AI_BASE_URL}/chat/completions` (default `https://api.openai.com/v1`, model default `gpt-4o-mini`, timeout `AI_TIMEOUT_MS` default 25000). Prompt includes page context, build summary, compact catalog, profiles, and strict JSON output instructions. Response parsing accepts JSON `{reply, actions, suggestions}` or plain text; actions are sanitized to internal `/` paths (max 4), suggestions to strings. On failure/unusable response, falls back to local reply with an explanatory note and `mode: 'local'`.
- Frontend integration: `AgentContext` mounts global widget (`AIAgentWidget`) in `SiteLayout`; `client/src/services/agent.js` fetches status on mount, posts last 16 messages + context, enforces 45s abort timeout, and returns mode/actions/suggestions. UI renders typewriter reveal, follow-up suggestions, safe internal links, retry state, and “Local guide”/“AI provider” badges (`MODE_COPY`).
- Server integration: `GET /api/agent/status` reports `{status, mode, aiConfigured, model, capabilities, disclaimer}` without keys; `POST /api/agent/chat` validates payload limits (16 messages, 4000 chars each, 64 KB body) and returns `{reply, mode, actions, suggestions}`.
- Context provided: page label/budget/use case/suggestions/samples from `usePageContext`, plus build items (max 12; slot/id/name/category/price/specs), total, complete/compatible flags, missing slots, metrics, and issues (max 12). Server sanitizes/truncates these before prompting.

### 10.2 Actual capabilities today

- Reviews current saved build: completeness, compatibility errors, warnings, metrics, missing slots, estimated total, data limits.
- Explains implemented vs unchecked compatibility factors.
- Searches/filters the 80-part catalog by category keywords, price cap, socket mention, and lists alternatives/compatible related options.
- Budget planning via `generateRecommendations` (explicit budget or page budget, usage profiles, plan comparison, cheapest compatible build).
- Explains game/software planning profiles and compares build suitability (uses illustrative planning targets, explicitly says not published requirements).
- Guide/follow-up actions to internal routes, buying checklist, page overview (home/builder/budget/games/game-detail/part-detail/catalog/sample-builds/cart), sample-build suggestions, upgrade suggestions.
- Browser fallback `scriptedAgent.js` supports simpler greetings, compatibility/build summary, games/software, budget, components, navigation, and fallback wording; it is distinct from and less capable than server `localAgent` logic.
- Agent cannot mutate accounts/cart/orders, cannot access live prices/stock, cannot stream tokens, cannot run real benchmarks/FPS, and does not have account/order data tools.

### 10.3 Configuration and limitations

- External AI requires only server-side `AI_API_KEY` (optional `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_MS`); no key is sent to the browser or included in status. Local mode needs no key.
- Known limitations/bugs:
  - `localAgent.js` hardcodes phrases like “80 parts across 8 categories” instead of deriving count; must be updated or refactored for DB catalog.
  - Controller calls `getAgentStatus()`/`generateAgentReply(payload)` without passing injected `env`, relying on `process.env` (noted in section 3).
  - Client 4xx error path can pass an error object into `AgentServiceError` and surface `[object Object]` (**Needs Verification** against live API response).
  - Two divergent local guide implementations (server full guide vs. browser demo script) can produce inconsistent fallback answers.
  - No rate limiting/abuse protection or cost control on `/api/agent/chat`; no persistence of conversations server-side; browser stores history max 60 messages.
  - No citation/live validation of AI provider output beyond action path sanitization and prompt rules; UI includes disclaimer that AI replies can be inaccurate.

---

## 11. 3D Model and Visual Assets

### 11.1 Libraries and assets

- Libraries: `three 0.187.0`, `@react-three/fiber ^9.8.2`, `@react-three/drei ^10.7.9`, plus `gsap` for intro DOM timelines.
- Hero model: `client/src/assets/models/gaming-pc.glb` — **4.0 MB** (4,113.5 kB built), pre-existing untracked user asset. It is preserved and not modified/compressed by this audit.
- Intro hardware models (6 files, total ~4.7 MB):
  - `desktop-processor.glb` 152 KB
  - `graphics-card.glb` 436 KB
  - `motherboard.glb` 1.4 MB
  - `nvme-ssd.glb` 124 KB
  - `pc-case.glb` 1.7 MB
  - `power-supply.glb` 948 KB
- Other visual assets: `forge-logo.webp` (136 KB), six use-case WebP images (~26–95 KB), and two agent PNGs (`agent-image.png` 1.5 MB, `agent-full-body-image.png` 1.1 MB). No static hero PC image remains; only the 3D model is used in the desktop hero.

### 11.2 Hero 3D loading and rendering

- `client/index.html` includes a media-gated `<link rel="preload" as="fetch" ... media="(min-width: 1025px)" crossorigin="anonymous" href="/src/assets/models/gaming-pc.glb">`; `client/src/features/hero/heroPreload.js` imports `HeroPCVisual.jsx` only when `(min-width: 1025px)` matches.
- `HomePage` lazy-loads `HeroPCVisual`; state/effect listens to the desktop media query so tablet/phone do not mount the R3F canvas or request the GLB.
- `HeroPCVisual.jsx`:
  - `HeroModel` uses `useGLTF(gamingPcUrl)`, `Environment`/`Lightformer` lights, ACES tone mapping, `dpr={[1, 1.75]}`, `frameloop="demand"`, camera FOV 28, fixed camera position/target, scaled/centered model, base three-quarter tilt (`BASE_YAW`, `BASE_PITCH`).
  - `useFrame` handles pointer-driven yaw/pitch with easing and calls `invalidate()` only while moving; first frame calls `onReady` so the CSS stage fades/eases in over its transition.
  - Pointer listeners on the hero compute normalized position and update targets; disabled under `prefers-reduced-motion`; leaves return to rest.
  - Four projected callouts (Tempered glass panel, CPU cooler, Graphics card, Front intake fans) are calculated with a matching `PerspectiveCamera` and updated per frame via direct SVG/DOM refs; resize handled by `ResizeObserver`.
  - `HeroSceneBoundary` catches scene errors and hides the stage; `useGLTF.preload(gamingPcUrl)` warms/shared-caches the fetch.
- `HeroDottedBackground.jsx`: single canvas behind hero at all viewports. Desktop >1024px: pointer-reactive dots with glow/push/expansion/brightness and settling loop. ≤1024px: independent ambient drifting dots with touch/swipe response, bounded drift, visibility/IntersectionObserver pausing, `ResizeObserver`, DPR capped at 2, static rendering under reduced motion. Note: `useDeferredValue`/`useMemo` not used; canvas draws synchronously with typed arrays.

### 11.3 Intro 3D

- `EntryBoundary.jsx` shows `CinematicIntro` only on `/` when `forge_intro_completed` is not `true` (dev session key also checked). After CTA click, `markIntroCompleted()` persists flag and reveals home with `RevealCurtain`.
- `CinematicIntro.jsx` uses `gsap` timelines (`IntroTimeline.js`), lazy `IntroScene`, `StageLoadBoundary`, focus handling, visibility/scroll lock, reduced-motion/WebGL fallback (`staticMode` if reduced motion, no WebGL, or stage failure), and a 22-second stage timeout.
- `IntroScene.jsx` lazily loads and renders R3F `Canvas`; `loadHardwareModels.js` loads 6 GLBs via Three `GLTFLoader` + `LoadingManager` with `Promise.allSettled` progress; `HardwareModel.jsx` clones and normalizes each scene; `HardwareModels.jsx` animates orbiting/entering/collapsing pieces; `BlackHole.jsx` + `AccretionDisk.jsx`/`ParticleSystem.jsx`/`GravitationalDistortion.jsx` use procedural shaders/geometry; `detectQuality()` selects high/balanced/lite DPR, antialias, shadows, particle/segment/env resolutions. `IntroScene` is desktop/tablet/mobile-agnostic but quality tiers adapt to width/pointer/deviceMemory; `getViewportLayout` adjusts orbit/camera/scale for portrait/tablet/desktop.
- Intro models are part of Vite build (~all emitted as hashed assets); lazy chunks keep them out of the initial main bundle, but intro-loading visitors will fetch all six models (~4.7 MB).
- **Needs Verification:** Actual frame rate, GPU load, memory behavior, and exact desktop/tablet/mobile rendering were not re-run in this audit.

---

## 12. Testing and Code Quality

### 12.1 Commands executed (actual results)

1. **`npm test`** (`node --test "tests/*.test.mjs"`):
   - **29 tests passed, 0 failed, 0 skipped**, duration ~999 ms.
   - Suites cover build engine/catalog/parser/compatibility/recommendations/suitability/related groups, local agent replies, AI provider status/call/fallback paths, auth/orders/persistence, and HTTP server behavior (routing, CORS, validation, static serving, missing dist).
   - Tests create temporary directories for data/dist and clean up; they did not create `server/data`.
2. **`npm run lint`** (`npm --prefix client run lint` → `oxlint`):
   - **0 errors, 15 warnings** across 70 files / 104 rules, ~193 ms.
   - Warnings include `react/set-state-in-effect` (AuthPanel, UseCaseSlider ×2, AccountModal), `react/immutability` (IntroScene director/camera mutations), and `react/only-export-components` (context hooks/exports and `useIntroEntryReveal`). These are warnings only; no config or source was changed.
3. **Production build** (`npx vite build --outDir <temp-dir> --emptyOutDir` from `client/`):
   - **Exit 0, built in ~1.51 s**, 2,896 modules transformed.
   - Emitted build: total ~14 MB; `index` JS ~504 KB (gzip 147 KB), CSS ~168 KB (gzip 27.5 KB), `Lightformer` chunk ~974 KB (gzip 262 KB), `HeroPCVisual` ~78 KB, `IntroScene` ~66 KB, `CinematicIntro` ~83 KB, plus GLB/image assets.
   - **Build warning:** Vite reports some chunks > 500 kB after minification (`Lightformer` and main `index` chunk); suggests code splitting/adjusting warning limit. This is a pre-existing optimization warning, not a build failure.
   - Build output was written to a temporary directory outside the project and deleted; no `client/dist` was created/modified.
4. **Git/secret check:**
   - `git status -sb`: `## main...origin/main` with only `?? client/src/assets/models/gaming-pc.glb`.
   - Secret-pattern grep over tracked files found no committed credentials/keys. Only `.env.example` blank placeholder for `AI_API_KEY` and test fixture dummy passwords were present (not reproduced here).

### 12.2 Other quality observations

- No root/client/server test for React components, E2E, accessibility automation, or coverage reporting is configured.
- No TypeScript; `jsconfig.json` exists but there is no typecheck script.
- `client/.oxlintrc.json` has strict hooks rule plus `only-export-components` warning; no ESLint/Prettier config found.
- Duplicate/dead code: `getPrebuiltsSync`/`prebuilts.json` currently unused by active UI; `authApi.listOrders` unused; Catalog loading duplicated in `ComponentsPage`; unused npm dependencies (`framer-motion`, `motion`, `@animate-ui/react`) increase install/build surface.
- Potential performance considerations:
  - `Lightformer`/three-related chunk is large; hero preload fetches 4 MB GLB on desktop, intro fetches ~4.7 MB of hardware models;
  - agent mascot PNGs total ~2.6 MB and are eagerly referenced by `AIAgentWidget`;
  - file store does blocking sync I/O;
  - large catalog pages have no pagination/virtualization (fine for 80 parts, a concern at thousands).

---

## 13. Security and Reliability Review

### 13.1 Confirmed strengths (verified in code/tests)

- Passwords hashed with `scryptSync`, random 16-byte salt per user, timing-safe verification; public user objects omit hash/salt.
- Session tokens: 32 random bytes; only SHA-256 hash persisted; `HttpOnly`, `SameSite=Lax`, `Path=/`, optional `Secure`; 30-day expiry pruning; logout deletes current session and clears cookie.
- Login failure uses generic error (`invalid_credentials`), reducing email enumeration on login; registration duplicate email intentionally returns 409.
- Auth/order endpoints require valid session; orders are filtered by authenticated `userId`; public order omits `userId`.
- Server recomputes order prices from catalog rather than trusting client prices (test explicitly submits `unitPrice: 1` and gets catalog total).
- Build order lines require exactly 8 parts and `complete && compatible`; payment method restricted to `pay_on_delivery`.
- JSON body size limit (64 KB), JSON shape validation, message/context limits, action URL sanitization to internal `/` paths for AI output.
- CORS allowlist with explicit origins and credentials; denied origins receive no CORS header.
- Static file server checks path containment after URI decoding and rejects malformed URIs/NUL; missing assets 404, unknown API 404/405 JSON, generic 500 for unknown errors.
- `.env` and `server/data` are gitignored; no production secrets found in tracked files.

### 13.2 Confirmed gaps / vulnerabilities in implementation

- **No password reset flow** (501 placeholder); no email verification or account recovery.
- **No rate limiting / brute-force protection** on login, registration, forgot-password, or `/api/agent/chat` (the latter can incur external AI provider cost when configured).
- **No CSRF protection token** for cookie-authenticated state-changing endpoints; `SameSite=Lax` is the only mitigation. Cross-subdomain/same-site deployment implications need review.
- **No security headers** (CSP, X-Content-Type-Options, X-Frame-Options/frame-ancestors, Referrer-Policy, HSTS) observed in server responses.
- **Cookie `Secure` is not forced by default**; relies on `FORGE_COOKIE_SECURE=true` or trusting `x-forwarded-proto: https`. If deployed behind a proxy without proper configuration, session cookies may travel over HTTP.
- **`CORS_ORIGIN=*` with `Access-Control-Allow-Credentials: true`** is supported by code; this combination is unsafe and should be disallowed in production configuration/tests.
- **No admin authorization or roles**; no admin functionality exists yet, but future catalog/order admin endpoints will need explicit access control.
- **PII at rest unencrypted in JSON**: addresses, phone numbers, emails, password hashes/salts live in `forge-db.json`; no file-permission hardening or data-retention/deletion API.
- **File storage reliability:** synchronous writes block event loop; in-memory cache + last-write-wins across processes; temp file per PID; malformed JSON silently resets to empty; no backup/schema migration/locking.
- **No request logging/audit trail**, request IDs, or error telemetry; unknown errors only logged to console.
- **`localAgent.js` and static data duplication** can drift from catalog truth; hardcoded counts.
- Potential client error-message bug for 4xx agent responses (`[object Object]`) noted in sections 2.3/10.3 — **Needs Verification** live.

### 13.3 Potential risks requiring further testing / production review

- Actual TLS/proxy deployment (`x-forwarded-proto` spoofing if server directly exposed) — **Needs Verification**.
- Cookie/session behavior behind a reverse proxy and multi-instance deployment — **Needs Verification** (single-process local only verified by tests).
- AI provider prompt-injection/data exfiltration and output safety beyond action path sanitization — **Needs Verification**; server prompt includes only catalog/context, but provider is external and responses are displayed as text.
- Static file symlink behavior inside `client/dist` — containment check inspects resolved lexical path; symlink escape was not tested — **Needs Verification**.
- XSS/rendering safety: React escapes rendered text; outward links are internal router links; no `dangerouslySetInnerHTML` observed in inspected code — still worth automated CSP/XSS review as catalog data becomes external and untrusted.

---

## 14. Current Project Status

Statuses are based on actual code inspection. “Needs Verification” is used where source exists but runtime/browser behavior was not re-executed in this audit.

| Feature | Status | Evidence / notes |
|---|---|---|
| Homepage | Implemented | `HomePage.jsx`, `HomeDiscover.jsx`, `UseCaseSlider.jsx`, `ReadyMadeBuilds.jsx`, `HowItWorks.jsx`; visual runtime not re-tested here |
| Component catalog | Implemented | `ComponentsPage.jsx` with search/filter/sort over bundled JSON; static data, no API/DB |
| Component details | Implemented | `ComponentDetailPage.jsx` + `getRelatedGroups` + build compatibility |
| PC builder | Implemented | `BuilderPage.jsx`, `BuildContext.jsx`, `PartPickerModal.jsx`; localStorage only |
| Compatibility engine | Partially Implemented | `shared/buildEngine.js` covers 5 core rules + warnings; many physical/electrical/interface checks missing |
| Cart | Frontend Only | `CartContext.jsx`/`CartDrawer.jsx`; localStorage only, no server cart/user association |
| Registration | Implemented | `POST /api/auth/register`, validation, scrypt hashing, session cookie |
| Login | Implemented | `POST /api/auth/login`; generic failure; no rate limiting |
| Account/profile | Partially Implemented | Delivery profile edit + sign out in `AccountModal`; no email/password change, delete account, or order history UI |
| Address management | Implemented | Single saved delivery address on user + per-order gift snapshot + optional `saveToProfile`; no multiple addresses |
| Forgot password | Not Implemented | UI exists; API always returns `501 password_reset_unavailable` |
| Order creation | Implemented | `POST /api/orders` with auth, validation, repricing, COD recording; no payment processing |
| Order history | Backend Only | `GET /api/orders` and `listOrders` client function exist; no UI consumes it |
| AI agent | Implemented | Server local guide default, optional server-side AI provider, browser fallback, widget/typewriter; limitations and minor bugs noted |
| 3D model | Implemented | Desktop hero `gaming-pc.glb` + cinematic intro hardware models; actual FPS/responsive rendering **Needs Verification** |
| Responsive design | Implemented | Extensive CSS media queries and JS matchMedia gates; visual QA not re-run in this audit (**Needs Verification**) |
| Games & software suitability | Implemented | Curated planning profiles + 4-metric suitability; explicitly illustrative, not real benchmarks |
| Sample builds / budget plans | Implemented | `generateRecommendations`, `SampleBuildsPage`, `BudgetPage`, `ReadyMadeBuilds` |
| Admin/product management | Not Implemented | No admin UI/roles/routes |
| External component data integration | Not Implemented | Catalog is static JSON; no import/validation/storage pipeline |
| Server-side saved PC builds | Not Implemented | Only localStorage `forge.build.v1` |
| Payment processing | Not Implemented | COD recording only; no gateway |

---

## 15. Recommended Backend Development Roadmap

The ordering below is adjusted to the actual codebase: **catalog truth and persistence must come before catalog-dependent backend features**, because the compatibility engine, agent, pricing, and orders all depend on part data. Auth/security hardening should begin early and run alongside each phase rather than waiting until the end, since accounts and orders already store real PII and orders are live. Recommended sequence:

### Phase 1 — Database foundation and data migration
- **Objective:** Replace the single JSON file with a proper database and migrations while preserving existing user/order data and API contracts.
- **Existing reusable code:** `server/src/store/fileStore.js` method surface (`findUserById`, `findUserByEmail`, `createUser`, `updateUser`, `createSession`, `findSession`, `deleteSession`, `createOrder`, `listOrdersByUser`), service/controller separation, existing tests.
- **New functionality:** choose DB (e.g., SQLite/PostgreSQL) and data access layer; schema for users, sessions, orders, order items, delivery snapshots; migration/import script from `forge-db.json`; transactions; indexes; backup strategy; connection lifecycle in `createForgeServer`.
- **Files likely affected:** `server/src/store/*`, new `server/src/db/*` or migrations, `server/src/server.js`, `server/src/services/authService.js` (session expiry queries), `server/src/controllers/orderController.js`, `server/src/app.js`, `.env.example`, tests.
- **Dependencies:** none (first phase).
- **Completion tests:** existing 29 tests pass against DB adapter; new migration idempotency/corruption/reconnect tests; concurrent order/session write tests; restart persistence test.

### Phase 2 — Security and auth completion
- **Objective:** Make account/session handling production-safe before exposing more backend surface.
- **Existing reusable code:** `authService.js` validation/scrypt/session helpers, `authController.js` cookie middleware, `http.js` CORS/error helpers, `AuthPanel`/`AccountModal` UI.
- **New functionality:** rate limiting/lockout, security headers, CSRF strategy or strict same-site policy, forced Secure cookies in production, request logging/audit, real forgot-password/reset-token flow (requires email provider/config), email verification (if required), session revocation/cleanup job, disallow unsafe wildcard CORS with credentials, account deletion/data export, password change.
- **Files likely affected:** `server/src/middleware/http.js`, `authController.js`, `authService.js`, `apiRoutes.js`, `app.js`, new mail/rate-limit services, `.env.example`, `client/src/services/auth.js`, `AuthPanel.jsx`, `AccountModal.jsx`, tests.
- **Dependencies:** Phase 1 DB preferred for durable reset tokens/audit/sessions.
- **Completion tests:** rate-limit tests, CSRF/cookie/Secure/header integration tests, forgot-password token expiry/single-use tests, unauthorized access negative tests, existing auth tests updated.

### Phase 3 — Database-backed component catalog and read APIs
- **Objective:** Make the catalog the backend source of truth and serve it via API/DB instead of bundled JSON.
- **Existing reusable code:** `parts.json` seed data, `client/src/services/catalog.js`, `catalogMeta.js`, `ComponentsPage` filters, `PartVisual`.
- **New functionality:** schema for categories/manufacturers/parts/spec attributes/price snapshots/media; seed/migration from `parts.json`; catalog repository/service; `GET /api/catalog`, `GET /api/parts`, `GET /api/parts/:id`, category/manufacturer/filter endpoints with pagination; async frontend loading/error/cache strategy; preserve existing part IDs for local cart/build compatibility.
- **Files likely affected:** new server catalog controller/service/routes/store; `server/src/routes/apiRoutes.js`; `client/src/services/catalog.js`; `client/src/context/BuildContext.jsx`, `CartContext.jsx`; `ComponentsPage.jsx`, `ComponentDetailPage.jsx`, `PartPickerModal.jsx`, `BuildRecommendationCard.jsx`, `HomePage`/`HomeDiscover.jsx`, `BuilderPage.jsx`, `BudgetPage.jsx`, `SampleBuildsPage.jsx`, `ReadyMadeBuilds.jsx`; tests.
- **Dependencies:** Phase 1 DB, Phase 2 security for write/admin routes later.
- **Completion tests:** API contract tests, pagination/filter tests, seed parity test (80 parts/8 categories), frontend loading/empty/error states, cart/build normalization against async catalog, compatibility/recommendation regression tests.

### Phase 4 — Admin catalog management and external import pipeline
- **Objective:** Allow adding/editing/deleting products and importing from external data sources without manual entry.
- **Existing reusable code:** validation patterns from `authService.js`, `parsePart`/`parsePrice` compatibility parser, catalog schema/APIs from Phase 3.
- **New functionality:** admin auth/roles; CRUD endpoints and UI/CLI; import providers/connectors; raw import staging and dedupe/provenance; spec normalization/validation; conflict/review queue; soft delete/status; audit log; scheduled price/spec refresh.
- **Files likely affected:** new server admin/import controllers/services/routes, DB tables, admin UI or CLI scripts, catalog service, `shared/buildEngine.js` (typed attribute parsing), tests.
- **Dependencies:** Phase 3 catalog APIs/DB; Phase 2 admin security.
- **Completion tests:** import fixtures validated/deduped, rejected bad rows with field errors, admin authorization tests, provenance/price timestamp tests, no regression in existing catalog IDs.

### Phase 5 — Structured specifications and compatibility engine expansion
- **Objective:** Replace regex-only checks with validated attributes and implement missing physical/electrical/interface rules.
- **Existing reusable code:** `shared/buildEngine.js` `checkBuild`, `parsePart`, slot/category maps, issue system, `CompatibilityPanel`, server order validation, tests.
- **New functionality:** typed spec schema/versioning; GPU length vs case clearance; cooler height vs case; radiator size/position vs case; fan support; PSU wattage vs estimated load; PSU connectors; storage interfaces/M.2/SATA/bays; exact sockets/chipset/BIOS; RAM slots/capacity; recommendation-time full validation including memory type; unknown-data warning policy.
- **Files likely affected:** `shared/buildEngine.js`, catalog/part schema + parser, `orderController.js`, `localAgent.js`/`agentService.js`, `CompatibilityPanel.jsx`, detail/builder components, tests.
- **Dependencies:** Phase 3/4 structured catalog attributes.
- **Completion tests:** unit matrix per rule (positive/negative/unknown-data), regression on existing catalog, server rejects incompatible orders for new rules, frontend panel messages.

### Phase 6 — Saved PC builds and cart persistence
- **Objective:** Tie builds and carts to accounts/devices without losing localStorage behavior.
- **Existing reusable code:** `BuildContext`, `CartContext`, build normalization, order build validation, auth middleware/DB.
- **New functionality:** DB tables and authenticated CRUD for saved builds/carts; guest cart merge on login; sync strategy and conflict resolution/versioning; optional shareable build links; migrate existing localStorage data.
- **Files likely affected:** new server controllers/services/routes/store; `BuildContext.jsx`, `CartContext.jsx`; `BuilderPage.jsx`, `CartDrawer.jsx`, `AccountModal.jsx`, `CheckoutPage.jsx`; tests.
- **Dependencies:** Phase 1 DB, Phase 2 auth, Phase 3 catalog (build references parts).
- **Completion tests:** save/load/rename/delete build API auth tests, cross-device persistence, guest-login merge tests, offline/localStorage fallback, existing build/cart behavior regression.

### Phase 7 — Checkout, orders, and fulfillment improvements
- **Objective:** Complete order lifecycle and align frontend/backend order data.
- **Existing reusable code:** `orderController.js` repricing/build validation, `CheckoutPage.jsx`, `OrderConfirmation`, `authApi` order methods, Phase 1 DB.
- **New functionality:** preserve build names/strategy metadata in request validation or derive from catalog; order detail/history UI + `GET /api/orders/:id`; status transitions/cancellation/fulfillment admin; inventory/stock checks; idempotency keys; pagination; email/notifications; optional payment gateway integration only if actually implemented; shipping/tax model if required.
- **Files likely affected:** `orderController.js`, `apiRoutes.js`, new order services, `CheckoutPage.jsx`, new order history page/route, `AccountModal.jsx`/navigation, `client/src/services/auth.js`, tests.
- **Dependencies:** Phase 1 DB, Phase 2 auth/security, Phase 3 catalog, Phase 6 optional cart persistence.
- **Completion tests:** order owner isolation (other user cannot read/cancel), client/server price mismatch test, status transition authorization, idempotent duplicate submission, order history UI flow.

### Phase 8 — AI agent integration with new catalog/data
- **Objective:** Keep agent answers grounded in the new catalog/DB and remove duplicated/static data assumptions.
- **Existing reusable code:** `agentService.js` provider adapter/fallback, `localAgent.js` intent routing, `AgentContext`/`AIAgentWidget`, shared engine, tests.
- **New functionality:** catalog service injection/prompt compaction from DB; derive counts dynamically; unify browser fallback with server-safe logic or clearly bounded scope; rate limiting/cost controls; optional provider streaming; conversation evaluation/safety; pass injected `env` through controllers; fix 4xx error message handling; localized/tool-calling actions as appropriate.
- **Files likely affected:** `agentController.js`, `agentService.js`, `localAgent.js`, `client/src/services/agent.js`, `client/src/lib/scriptedAgent.js`, `AgentContext.jsx`, `AIAgentWidget.jsx`, tests.
- **Dependencies:** Phase 3 catalog APIs/DB (and Phase 5 typed rules for richer explanations).
- **Completion tests:** agent replies reflect DB changes without redeploy, no hardcoded counts, provider failure/fallback tests, UI mode labels, rate-limit tests.

### Phase 9 — Production readiness and observability
- **Objective:** Harden deployment for real traffic and multiple instances.
- **Existing reusable code:** Node server request pipeline, tests, Vite build, env config pattern.
- **New functionality:** HTTPS/TLS/secure cookie enforcement, reverse-proxy trust config, security headers/CSP, structured logging/metrics/request IDs, health/readiness checks, graceful shutdown, dependency auditing, DB backups/restore drills, chunk/code-splitting optimization, CI pipeline (lint/test/build), E2E/browser tests, performance budgets for 3D/GLB/agent assets.
- **Files likely affected:** `server/src/app.js`, `server.js`, `middleware/http.js`, deployment configs, `client/vite.config.js`, CI files, tests/QA scripts, dependency packages.
- **Dependencies:** Phases 1–8; can begin partially alongside Phase 2.
- **Completion tests:** CI green for lint/test/build, E2E critical flows (auth, builder, cart, checkout, agent), security header/cookie checks, staging load/recovery test.

---

## 16. Final Technical Assessment

1. **What FORGE currently is:** A polished, frontend-heavy PC planning demo/application with a React 19/Vite SPA, a lightweight zero-dependency Node HTTP server, a shared JavaScript build/compatibility engine, a static 80-part demo catalog, localStorage build/cart/agent state, cookie-based file-backed accounts, COD-only order recording, and a genuine local-guide AI agent with optional server-side external AI integration.

2. **What is already working:** Homepage and responsive hero (including desktop 3D `gaming-pc.glb` with callouts and animated dotted background), catalog browse/search/filter/sort, part detail, 8-slot PC Builder with live compatibility panel, budget recommendations across 3 strategies, sample builds, games/software suitability comparisons, registration/login/logout/profile delivery update, cart drawer with local persistence, checkout with server-side repricing/build validation/COD order creation, order listing API, file persistence across restarts, agent status/chat with local fallback and typewriter UI, and a 29-test passing suite plus clean build/lint errors.

3. **What is incomplete:** Password reset (501) and email verification, real database and migrations, server catalog/admin/import APIs, external component data import, saved server-side builds, server cart/account sync, order history UI, order detail/status/cancel/fulfillment, online payments, many PC compatibility rules, account management beyond delivery profile, rate limiting/security headers/CSRF/observability, and browser/E2E automated coverage.

4. **Biggest architectural problems:**
   - Product catalog is duplicated static JSON consumed independently by the frontend, backend order controller, and agent services; no single DB source of truth exists, and frontend state/contexts assume synchronous module-level catalog access.
   - File-backed JSON persistence has single-process/last-write-wins semantics, synchronous I/O, and silent corruption reset—unsuitable for scaling or concurrent instances.
   - Compatibility engine is regex-over-free-text with a narrow rule set and silent assumptions (generic LGA wildcard, no dimension/power/interface checks, recommendation base-selection gap).
   - Two divergent local agent implementations and partially duplicated catalog/rule assumptions across server/browser.

5. **Most important technical risks:**
   - Data loss/corruption and concurrency races in `forge-db.json`; PII/password hashes stored unencrypted in one JSON file.
   - Account/session/agent endpoint abuse due to missing rate limiting, CSRF/security headers, default non-Secure cookies, and possible unsafe `CORS_ORIGIN=*` with credentials.
   - Scaling catalog to thousands of external parts will break regex compatibility assumptions and synchronous catalog imports; recommendation/order validation could pass unverified physical incompatibilities.
   - AI provider cost/exposure and fallback divergence; minor client error-message bug on 4xx agent responses.
   - 3D/asset weight (~4 MB hero GLB, ~4.7 MB intro GLBs, ~2.6 MB agent PNGs, large Lightformer chunk) affects load/perf budgets, and runtime performance was not re-verified in this audit.

6. **What should NOT be changed unnecessarily:**
   - The FORGE visual identity, design tokens in `client/src/index.css`, custom CSS architecture, responsive breakpoints, reduced-motion behavior, and accessibility-focused interaction patterns (focus trapping, skip links, ARIA labels).
   - The shared-engine design in `shared/buildEngine.js` (keep one rule engine used by client, server, and tests) and the existing honesty/disclaimer behavior (“planning estimates”, “not published requirements”, unchecked-factor disclosures).
   - The zero-dependency simplicity where it remains sufficient for the HTTP layer (no need to rewrite the HTTP server just to add endpoints), the safe session/password primitives (`scrypt`, hashed tokens, HttpOnly cookie), existing API response shapes/error envelope unless versioned deliberately, and existing localStorage key compatibility for users during migration.
   - The pre-existing untracked `client/src/assets/models/gaming-pc.glb` (preserve it; do not recompress/replace without explicit approval).

7. **Recommended first backend development task:** **Introduce a real database abstraction and migrate the existing `users`/`sessions`/`orders` store behind the existing `fileStore` method surface, with a data-import script and migration tests.** Immediately after (or in the same milestone), lock down production auth basics (Secure cookie/security headers/rate limits). Rationale: accounts and orders are already accepting real PII with a single-process JSON file that can silently reset and cannot scale; all later phases (password reset tokens, catalog DB, saved builds, order history) depend on durable transactions and proper schema. Starting with catalog UI or new compatibility rules before a reliable data layer would build more on a fragile foundation.

8. **Exact files to inspect/modify when starting that first task:**
   - Inspect/replace implementation behind: `server/src/store/fileStore.js` (keep or preserve its exported `createFileStore`/`resolveDataDir` surface while delegating to new DB module), `server/src/server.js` (`createForgeServer` store creation wiring), `server/src/services/authService.js` (session TTL/validation interactions), `server/src/controllers/authController.js`, `server/src/controllers/orderController.js`, `server/src/app.js` (startup/env), `.env.example` (database URL/config vars), `.gitignore` (ensure DB files/secrets ignored), and `tests/auth.test.mjs`, `tests/server.test.mjs` (and add migration/concurrency tests). Frontend files should not need modification for this first task except confirming API contracts remain unchanged; update `README.md` storage section only after implementation is approved and tested.

---

## Audit Completion Summary

- **Report location:** `C:\Users\Asus\OneDrive\Desktop\Forge\FORGE_PROJECT_AUDIT.md`
- **Inspected successfully:** Complete project tree/configs/scripts; all server source modules (app, server, routes, middleware, controllers, services, store); shared build engine; frontend entry, routing, layouts, contexts, services, lib helpers, data files, pages, shared components, hero feature, intro feature; tests; README; CSS/media-query coverage; dependency/import usage; git status and tracked-secret scan; ran tests, lint, and temporary-output production build.
- **Could not be verified (marked Needs Verification):** Live browser/device visual and interaction QA at each viewport (including 3D FPS/loading/memory behavior), real deployment/proxy/TLS behavior, live AI provider connectivity, live 4xx agent error UI behavior, symlink static-serving edge cases, and runtime behavior of untested UI flows.
- **Existing project files modified:** **No.** Only this new audit file was created in the project. `client/src/assets/models/gaming-pc.glb` remains untouched and untracked; no database was created, no packages installed, and no build output was left in `client/dist`.
