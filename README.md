# FORGE: Plan, build, and understand your PC

**FORGE** is a PC planning and hardware discovery web app. It combines a component catalog, compatibility-checked PC Builder, budget-based plan generation, games & software planning profiles, checkout and a FORGE Agent. PostgreSQL is the source of truth for the catalog and, after migration `004_account_persistence.sql` is applied, production accounts and sessions. Orders remain in the JSON file store.

> **Data notice:** Catalog prices and specifications are planning estimates, not live retail offers. Games & software profiles are planning targets, not published system requirements. FORGE checks only the attributes present in the part specifications; see [Compatibility checks](#compatibility-checks) for what is and is not verified.

## Tech stack

- **Frontend:** React 19, Vite 8, React Router 7, React Three Fiber, Three.js, drei, Lucide icons, Tailwind CSS tooling, custom CSS, Oxlint
- **Domain engine:** ESM modules in `shared/` used by the client and server
- **Backend:** Node.js HTTP server (`server/`) using native HTTP handling and `pg` for PostgreSQL
- **Database:** PostgreSQL catalog, production accounts and sessions; file-backed orders
- **Optional AI:** server-side OpenAI-compatible API integration
- **Tests:** Node's built-in test runner (`node --test`)

## Quick start

Requirements: Node.js **20.12+** (developed on Node 24), PostgreSQL, and npm dependencies in `client/` and `server/`.

```bash
# development: starts API server on :3001 and Vite client on :5173
npm run dev

# or run them separately
npm run dev:server
npm run dev:client

# production build + serve the built SPA and API from one server
npm run build
npm start

# quality checks
npm run lint
npm test
```

For a fresh checkout, install frontend and server dependencies with `npm --prefix client install` and `npm --prefix server install`. Open http://127.0.0.1:5173 in development (Vite proxies `/api` to `http://127.0.0.1:3001`). `npm run dev` starts both processes; PostgreSQL connection verification and migrations complete before the API listens.
In production after `npm run build`, `npm start` serves the built client and API from http://127.0.0.1:3001 and also requires PostgreSQL.

Other scripts: `npm run preview` runs the Vite preview server for `client/dist`.

## Environment configuration

Copy `.env.example` to `.env` in the project root (the server loads it if present) or pass variables through your shell/process manager. `.env` is ignored by git.

| Variable | Purpose |
| --- | --- |
| `PORT` | API server port, default `3001` |
| `HOST` | API bind address, default `127.0.0.1` |
| `CORS_ORIGIN` | Optional comma-separated trusted browser origins for direct API calls and cookie-authenticated mutations; otherwise dev localhost origins are allowed |
| `AI_API_KEY` | Optional **server-side only** key for an OpenAI-compatible chat endpoint. Leave empty for local guide mode |
| `AI_BASE_URL` | Optional base URL, default `https://api.openai.com/v1` |
| `AI_MODEL` | Optional model name, default `gpt-4o-mini` |
| `AI_TIMEOUT_MS` | Optional AI request timeout, default `25000` |
| `VITE_AGENT_API_URL` | Optional client build-time override for the API base URL; normally leave empty so `/api` is same-origin/proxied |
| `FORGE_DATA_DIR` | Optional directory for the file-backed order store and preserved legacy JSON data, default `server/data` |
| `FORGE_COOKIE_SECURE` | Set to `true` to force `Secure` outside production; production cookies are always Secure, and direct/forwarded HTTPS is detected |
| `DB_HOST` | PostgreSQL host, default `127.0.0.1` |
| `DB_PORT` | PostgreSQL port, default `5432` |
| `DB_NAME` | PostgreSQL database name, default `forge` |
| `DB_USER` | PostgreSQL application role, default `forge_app` |
| `DB_PASSWORD` | Role password; configure locally or in the process environment, never commit it |
| `DB_POOL_MAX` | Maximum connections in the application pool, default `10` |

**AI security:** `AI_API_KEY` is read only in `server/src/services/agentService.js`. It is never included in API responses, logs, prompts sent to the client, or frontend code. `/api/agent/status` reports only the mode and model name.

Credentialed CORS requires an exact configured origin; wildcard entries do not grant cross-origin access. Cookie-authenticated POST/PUT account and order mutations reject browser `Origin` values unless they match the request origin or an exact configured `CORS_ORIGIN`. Keep the frontend same-origin where possible and configure explicit trusted origins for split deployments.

### AI modes (honest behavior)

- **`local` (default, no credentials required):** The agent answers from the FORGE demo catalog, the build engine, and the live page/build context via `server/src/services/localAgent.js`. Replies are deterministic and clearly labeled as local guide output. The widget shows a `Local guide` badge.
- **`ai` (requires `AI_API_KEY` on the server):** `/api/agent/chat` calls `${AI_BASE_URL}/chat/completions` with a server-built system prompt containing the current page context, saved build summary, demo catalog, and illustrative profiles. The model is instructed to return JSON with `reply`, safe internal `actions`, and `suggestions`. The widget shows an `AI provider` badge.
- **Provider failure:** If the AI request fails, times out, or returns an unusable response, the server falls back to the local guide reply and appends a note explaining that the configured AI provider was unavailable. The response reports `mode: "local"` so the UI badge is updated honestly.
- **No API available:** If `/api/agent/chat` is unreachable, returns a 5xx error, or sends malformed data, the browser falls back to the bundled scripted guide in `client/src/lib/scriptedAgent.js` through `client/src/services/agent.js`. It follows the same catalog/build rules, stays labeled `Local guide`, and delays the reply so the typing indicator is visible. Local-mode replies from the server also wait for a minimum 550 ms before rendering so the typing state is shown.

No external AI call is made from the browser.

## API

| Method | Route | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server status, uptime, timestamp |
| `GET` | `/api/catalog` | PostgreSQL catalog metadata and all products |
| `GET` | `/api/catalog/categories` | Categories with product counts |
| `GET` | `/api/catalog/categories/:categorySlug/products` | Products for a category |
| `GET` | `/api/catalog/products?category=:categorySlug` | Products, optionally filtered by category slug |
| `GET` | `/api/catalog/products/:productId` | One product |
| `GET` | `/api/agent/status` | Agent mode (`local` / `ai`), configured flag, model name, disclaimer |
| `POST` | `/api/agent/chat` | Body: `{ messages: [{ role, content }], context: { page, build } }`. Returns `{ reply, mode, actions, suggestions }` |
| `POST` | `/api/auth/register` | Creates a PostgreSQL account and session; sets the `forge_session` HttpOnly cookie |
| `POST` | `/api/auth/login` | Verifies the PostgreSQL account and creates a database session |
| `POST` | `/api/auth/logout` | Revokes the PostgreSQL session and clears its cookie |
| `GET` | `/api/auth/me` | Returns `{ user }` for a valid database session, or `{ user: null }` |
| `PUT` | `/api/auth/profile` | Authenticated update to saved delivery-profile fields in PostgreSQL |
| `POST` | `/api/auth/forgot-password` | Validates the email and returns `501 password_reset_unavailable` |
| `GET` | `/api/orders` | Authenticated list from the file store, newest first |
| `POST` | `/api/orders` | Authenticated; rechecks prices and builds against PostgreSQL, then persists the order in the file store |

`POST /api/agent/chat` validates the payload (non-empty message list ending in a user message, 16-message / 4000-char limits, 64 KB body limit), filters action values to paths beginning with `/`, and returns JSON errors with `error.code` / `error.message`. The current filter also accepts `//host` network-path references; see the security finding in the [Backend Inspection Report](docs/BACKEND_INSPECTION_REPORT.txt). Auth and order endpoints return field-level validation errors in `error.fields`.

No development mock-authentication routes or credentials are provided. Server authorization is enforced for profile updates and order read/write endpoints. CORS preflights are handled before route dispatch.

**Account security:** after migration 004 is applied, accounts and sessions use PostgreSQL. Passwords use the existing `scrypt` implementation with a per-user random salt. A random 32-byte session token is sent only in the HttpOnly cookie; PostgreSQL stores its SHA-256 hash and a 30-day expiration. Email uniqueness is enforced by PostgreSQL after application normalization. For cookie-authenticated account/order mutations, a supplied `Origin` must be same-origin or an exact configured `CORS_ORIGIN`; requests without Origin remain allowed for non-browser clients. `SameSite=Lax` remains enabled, and production cookies always use `Secure`. Password reset is unavailable (HTTP 501); orders remain JSON-file-backed.

## Routes

| Route | Page |
| --- | --- |
| `/` | Home with hero (interactive dotted backdrop on every viewport, desktop-only 3D PC visual with callouts), four entry paths, featured components, use-case carousel, readymade builds with budget filter, and how-it-works |
| `/products` | Component catalog with category strip, search, manufacturer/price filters, sort, states |
| `/products/category/:categorySlug` | Catalog filtered to one of 8 categories |
| `/products/part/:partId` | Component detail with specs, build compatibility, related parts |
| `/builder` | PC Builder with 8 slots, picker modal, live compatibility panel, quick-start plan, auto-save |
| `/budget` | Budget finder with preset budgets, use cases, three strategies, dynamic minimum budget |
| `/games` | Games & software profiles with search, kind filter, sort, suitability comparison. Requires a complete 8-part build; otherwise shows a build-required message with links to the PC Builder |
| `/games/:profileId` | Profile detail with planning targets vs saved build and a matching budget plan. Same build requirement as `/games` |
| `/builds` | Sample builds generated from the engine |
| `/checkout` | Cart review, login/sign-up gate, delivery and gift details, order placement and confirmation |
| `/account` | Account dashboard; the development route guard checks the development session |
| `/login` | Development-only sign-in with return-path support for Account and Checkout |
| `*` | Not-found page |

## Project structure

```
client/                  React + Vite frontend
  src/assets/            Local GLBs (desktop hero + intro), brand artwork, use-case imagery, and FORGE Agent mascot images
  src/components/        Shared UI: header, footer, responsive part cards, cart drawer, picker modal, compatibility panel, account modal, auth panel, address fields, AI widget, mobile tab bar
  src/features/intro/    One-time cinematic intro scene
  src/pages/             Home, Builder, Budget, Games, GameDetail, ComponentDetail, SampleBuilds, Checkout, Account, DevLogin, NotFound
  src/context/           BuildContext (auto-saved build), AuthContext (session + account dialog), CartContext (local cart + drawer UI), and AgentContext (global chat/history/page context)
  src/data/              parts.json seed/test snapshot, games.json profiles, prebuilts.json sample cards
  src/services/          API catalog loader, PostgreSQL auth/order clients, and Agent client
  src/lib/               Category metadata, delivery/auth validation helpers, price input sanitizer, scripted agent guide, and shared sample build scenarios
  src/styles/            Shared UI primitives (ui.css)
server/                  Node HTTP API + static production serving
  src/app.js             Pool creation, PostgreSQL verification, migration/listen/shutdown lifecycle
  src/db/                PostgreSQL pool, migration runner, SQL migrations and catalog seed
  src/services/          Catalog/auth repositories, AI/local agent, auth/password helpers
  src/controllers/       Catalog, agent, PostgreSQL auth, and order handlers
  src/routes/            API route table
  src/middleware/        JSON body/error/CORS/cookie helpers
  src/store/             File-backed order store; legacy auth arrays remain inert/preserved
shared/buildEngine.js    Compatibility rules, budget generator, suitability, related parts
scripts/dev.mjs          Runs API server and Vite together
tests/                   Engine, local agent, AI service, auth/order, and HTTP server tests
```

### PostgreSQL schema and migrations

The last successful read-only inspection (before migration 004 was added) verified database `forge` on role `forge_app`, with four tables in `public`:

- `catalog_metadata`: singleton `id` (`smallint`), `metadata` (`jsonb` object), `snapshot_at` (`timestamptz`).
- `categories`: `id`, `name`, `slug`, `sort_order`, `product_category`. `id` is the primary key; name, slug, sort order, and product category are unique.
- `parts`: 13 columns: `id`, `category_id`, `mark`, `name`, `manufacturer`, nullable `model_number`, `price` (`numeric`), `currency`, `specs` (`jsonb`), `verification` (`jsonb`), `compatibility_coverage` (`jsonb`), `price_estimate_only`, `sort_order`. `category_id` references `categories(id)` with update cascade and delete restrict.
- `schema_migrations`: migration `filename` primary key and `executed_at` timestamp.

At that inspection, the database had 80 parts (10 in each of 8 categories) and three migration records: `001_catalog_schema.sql`, `002_catalog_seed.sql`, and `003_category_product_names.sql`. The current source adds `004_account_persistence.sql`, which creates `accounts` and `sessions`; it is applied by the normal migration runner on startup. PostgreSQL was unavailable during the account-persistence task, so applying migration 004 and verifying the resulting live schema remain pending.

The application uses PostgreSQL for catalog/category APIs and catalog checks during order creation. Account/session code also uses PostgreSQL after migration 004. Orders remain in `forge-db.json`; the current build and cart are browser-local. There are no PostgreSQL saved-build, cart, order, inventory, or admin tables. Migration 004 is applied in the currently configured local database; verify migration status separately for each deployment target. See the [Developer Guide](docs/DEVELOPER_GUIDE.md) and [Backend Inspection Report](docs/BACKEND_INSPECTION_REPORT.txt) for setup, cutover limits, and verification details.

## Compatibility checks

FORGE reports only what can be verified from the part specifications:

- **CPU ↔ motherboard socket** identifiers must match.
- **CPU cooler** must list mounting support for the CPU socket.
- **Motherboard form factor ↔ case** must match a form factor explicitly listed as supported by the case.
- **Memory generation ↔ motherboard** must match; missing memory type yields an unknown/warning result.
- **Cooler/case clearance:** liquid-cooler radiator size and air-cooler height are checked against explicit case fields when available.
- **GPU/case clearance:** GPU length is checked against explicit case clearance when both values are present.
- **Partial power and connector checks:** CPU max power + GPU board power is compared to PSU wattage as an incomplete estimate; listed GPU connectors are compared with listed PSU connectors.
- **Completeness:** all 8 required slots must be filled.

Missing evidence produces unknown/warning results rather than inferred compatibility. BIOS support, memory QVL/speed, M.2 lane sharing, RAM/cooler interference, whole-system/transient power draw, PSU cable count, fan interference, and regional revisions are not established. Catalog-level `compatibilityPairs` metadata is preserved, but the runtime engine uses structured product specifications rather than those pairs.

## Budget engine and suitability

- **Budget plans:** starts from the cheapest compatible 8-part base (`$562` in the catalog), then allocates remaining budget across value, balanced, and future-room strategies using use-case weights. Plans are deduplicated, sorted, complete, and checked.
- **Suitability:** compares four metrics (CPU cores, GPU VRAM, RAM, storage) against minimum/recommended targets in the 10 profiles. Overall statuses: `no-build`, `incomplete`, `below-minimum`, `meets-minimum`, `meets-recommended`.
- **Local storage keys:** saved build `forge.build.v1`, cart `forge.cart.v1`, agent history `forge.agent.history.v1`, cinematic intro completion `forge_intro_completed`. Production auth uses the HttpOnly `forge_session` cookie; development preview auth uses a separate HttpOnly cookie backed by API process memory. Neither auth session is in localStorage.

## Homepage hero

The homepage hero shows the eyebrow, headline, supporting copy, and a single primary "Start your build" CTA. Behind the content, a single lightweight `<canvas>` draws a subtle dot grid at every viewport size. On desktop the dots react to pointer movement with a soft glow plus local push, expansion, and brightness changes that ease back to rest when the pointer leaves, and the loop stops once settled. At ≤1024px the dots drift independently instead: each dot has its own random heading, curvature, speed, and sway, stays loosely anchored near its grid position with bounded drift, and responds to touch/swipe with a local push, drag impulse, and soft glow before gradually easing back to ambient motion. On non-desktop widths the animation loop runs only while the hero is in view and the tab is visible, caps device pixel ratio at 2, re-measures through a `ResizeObserver`, cleans up all listeners/observers/animation frames on unmount, and draws a static grid under `prefers-reduced-motion`.

- **Desktop (≥1025px):** the right side shows the assembled `gaming-pc.glb` tower in a lazy-loaded React Three Fiber canvas with four callout lines anchored to visible components: Tempered glass panel, CPU cooler, Graphics card, and Front intake fans. The model rests at a slight three-quarter tilt so the interior components are visible, grows and eases toward the pointer as it moves across the hero, and returns to rest when the pointer leaves (disabled under `prefers-reduced-motion`). The canvas uses `frameloop="demand"` with a local Lightformer environment, and the callout layer is projected from the same camera and rotation so lines and dots stay anchored to the components while the model tilts; labels never overlap the hero typography, and narrow desktop widths use compact label chips and a slightly smaller model. Only the 3D model is rendered — the earlier static WebP model has been removed, so nothing appears before the scene is ready. Loading is warmed on desktop only: a media-gated `<link rel="preload" as="fetch">` starts the GLB at HTML parse, and `heroPreload.js` imports the hero chunk without blocking the main bundle, while `useGLTF.preload` shares the cached fetch so the GLB is downloaded once. The model stage starts transparent and fades/eases up over 420ms from the first rendered frame, with no re-clone of the loaded scene and no model switch or flicker. The full description is shown.
- **Tablet (681–1024px):** no 3D visual, callouts, or model download/initialization; the description is shortened; the ambient drifting dotted backdrop responds to touch.
- **Phone (≤680px):** no 3D visual or model download; the eyebrow is hidden, and the headline, short description, and primary CTA are composed with balanced spacing over the ambient touch-responsive dotted backdrop.

`HeroPCVisual` is mounted only when `(min-width: 1025px)` matches, so the model is never requested at tablet or phone widths. The hero has a solid `--color-background` field with no gradient backdrop. The hero has no secondary "Explore Components" or "Plan by Budget" buttons. `client/src/assets/models/gaming-pc.glb` is a project-supplied asset kept outside version control; retain its source/license attribution when distributing it.

## Use-case carousel, cards, and compact layouts

Above 1024px the use-case slider keeps its automatic marquee with no navigation dots or controls. Each marquee group carries the same `20px` gap as its internal cards, including the seam between the primary and duplicate groups, and the animation duration is calculated from the full cycle width so spacing and speed stay consistent at every desktop width. At ≤1024px (tablet and phone) it disables autoplay and becomes a native horizontal scroll-snap carousel with manual touch/trackpad/mouse-drag scrolling, even `12px` card gaps and dimensions, and hidden scrollbars; the duplicate marquee group is hidden. No dots or Play/Pause controls are rendered at any width, and all animation stops under `prefers-reduced-motion`.

Component cards (homepage featured, catalog, and related parts) adapt to the viewport: on desktop (>1024px) they are detailed cards with category/manufacturer meta, name, specifications, price, and Add to cart / Add to build actions; on tablets (621–1024px) they show artwork, meta, name, a two-line specification summary, price, and a View Details link without actions; on phones (≤620px) they keep the compact layout with category icon artwork, component name, and View Details. The catalog grid uses wider columns on desktop for the detailed cards, three columns on tablets, and two columns on phones.

- **Price and budget inputs:** the Budget finder and homepage Readymade budget filter use `type="text"` inputs with `inputMode="numeric"` and `client/src/lib/priceInput.js` sanitization, so multi-digit prices are typed normally and no number-input spinners appear. Invalid or zero budgets show inline validation.
- **Dropdowns:** catalog sort/manufacturer, picker sort, and Games sort use the portal-based `SelectMenu` listbox with keyboard support. Hovered options use the FORGE violet tint, selected options use the accent tint, and selected+hovered has its own treatment for clear contrast.
- **Readymade builds:** the homepage section filters its ready builds by manual budget input, shows a live count and clear button, and renders an empty state naming the lowest available total with actions to clear the filter or open the Budget finder.
- **Tablet builder selector (721–1024px):** all slot cards are a fixed 92px tall. Empty cards show only the category heading and an accessible `+` button; filled cards show the part title with a `See Details` link and Change/Remove controls. Descriptions and inline specs are hidden at this breakpoint.
- **Phone homepage paths (≤640px):** a 2×2 grid of equal, title-only cards (PC Builder, Budget finder, Component catalog, Sample builds) with the same destinations.
- **Phone Budget finder use cases (≤560px):** a 2-column grid of equal, title-only use-case cards; selection behavior is unchanged.

## Navigation, account, cart, and checkout

The desktop header keeps the FORGE brand, an Account pill, the cart trigger, and the IRIS menu orb. The orb opens and closes the menu, Escape closes it and returns focus to the orb, and links close it; there is no separate close button. The IRIS menu lists four destinations — Components, PC Builder, Budget finder, Sample builds — and does not include Games & software, Cart, or How it works. The footer likewise has no Games & software link: Games & software is not an independent navigation destination and unlocks only once a complete 8-part build is saved, with direct visits before then showing a build-required message linking to the PC Builder. At ≤900px the orb and overlay menu are hidden and the fixed bottom tab bar (Home, Components, Builder, Cart, Account) handles navigation. Browsing, building, compatibility checks, and the budget finder never require an account.

In production, the header Account control opens the existing Log in, Sign up, and Forgot password dialog. The development preview uses a standalone `/login` and `/account` experience with mock credentials and a process-memory session; public browsing stays accessible. Password reset by email is not configured; the API responds with HTTP 501.

The cart is a right-side slide-in drawer opened only by clicking the header cart button or an explicit "View cart" control. Adding a single component or complete build updates the cart count and local storage silently without opening the drawer. The drawer shows added items with visuals, names, specifications, unit and line prices, quantity controls, removal, subtotal, a clear-cart confirmation, and an empty state. It closes from its close button, backdrop click, or Escape, restores focus, locks background scrolling, and preserves the cart across route changes and reloads.

**Proceed to checkout** navigates to `/checkout`. In development, unauthenticated visitors are sent to `/login` and returned to checkout after sign-in; production checkout retains its inline login/sign-up panel. The cart stays in localStorage across the flow. Signed-in visitors review their saved delivery details and can edit delivery for that order. Gift orders keep a separate recipient/delivery snapshot, and the saved profile changes only when the explicit save option is selected. The server recomputes item prices from PostgreSQL and checks builds, but order records are currently persisted to the JSON file store, not PostgreSQL. Payment is pay-on-delivery and card details are not collected. The legacy `/cart` URL redirects to `/`.

## Cinematic intro (development reset)

On the first visit to `/` (when `forge_intro_completed` is not set in localStorage), FORGE plays the one-time cinematic 3D intro and waits for the visitor to press **EXPLORE FORGE** before persisting `forge_intro_completed = true` and revealing the homepage. Visiting any other route, reloading after completion, or navigating back to Home does not replay it. With `prefers-reduced-motion` or unavailable WebGL/model loading, a simplified static intro with the same CTA is shown.

To replay the intro during development, clear the flag in the browser console (there is intentionally no visitor-facing reset button):

```js
localStorage.removeItem('forge_intro_completed')
```

Then reload the page on `/`. The 3D hardware uses the GLB files in `client/src/assets/models/` (`desktop-processor.glb`, `graphics-card.glb`, `motherboard.glb`, `nvme-ssd.glb`, `pc-case.glb`, `power-supply.glb`); the motherboard model already includes the RAM modules, so no standalone memory model is used. The black hole is procedurally built with Three.js shaders, geometry, and point particles.

## FORGE Agent widget

The widget is mounted once in `App.jsx` and is available on every page. It opens from a floating launcher into a chat panel with an empty-state introduction and suggestion starters, message input/send, a typing indicator before each reply, ordered message history, action links, follow-up suggestions, and error/retry handling. Each new assistant reply reveals its complete text with a typewriter animation and blinking caret; action links and follow-ups appear once the reveal finishes. Stored/reopened history renders immediately as full text, and `prefers-reduced-motion` skips the animation. It keeps conversation history across route navigation and reloads (persisted in `localStorage` under `forge.agent.history.v1`), sends current page context plus the saved build summary with each request, and labels replies `Local guide` or `AI provider` based on the response mode. It never claims to perform live compatibility, benchmark, or frame-rate analysis. The launcher is a labeled pill on desktop (>1024px) and a compact circular icon button at ≤1024px, positioned above the mobile tab bar and builder bar so it does not block primary controls. Mascot files: `client/src/assets/agent-image.png` (launcher/avatar) and `client/src/assets/agent-full-body-image.png` (welcome panel).

The bundled scripted response engine lives in `client/src/lib/scriptedAgent.js` (no backend required) and is kept separate from the chat UI; the server's deterministic local guide lives in `server/src/services/localAgent.js`. Either can be swapped for a future backend without changing the widget.

## External requirements / not included

- Real hardware feeds, retail pricing, or stock APIs are **not** integrated; catalog prices are planning estimates.
- AI mode requires your own OpenAI-compatible provider credentials (`AI_API_KEY`, optionally `AI_BASE_URL` and `AI_MODEL`) configured on the server.
- Online payment processing is not integrated; orders are recorded with payment collected on delivery.
- Password reset by email requires an email provider and reset-token flow, which is not implemented yet (`/api/auth/forgot-password` returns 501).
- Orders still use one JSON file (`forge-db.json` in `FORGE_DATA_DIR`), which is not a shared multi-instance database. Existing legacy `users`/`sessions` arrays are not read for authentication and are retained by remaining file-store writes; they are not automatically imported. Do not cut over an environment containing legacy accounts until an ID-preserving import has been separately prepared and verified.

## Current backend status

Implemented: PostgreSQL pool startup verification; ordered transactional migrations protected by an advisory lock; PostgreSQL-backed catalog reads; seeded catalog; public catalog endpoints; shared compatibility and budget engine; production auth endpoints with hashed passwords and server-checked sessions; order validation and catalog-price recomputation; local Agent and optional server-side AI provider.

Still file- or browser-backed: orders, current build, and cart. The PostgreSQL account/session migration and repository are implemented in source, but live migration/runtime verification remains pending because PostgreSQL was unavailable during this task. Password-reset email, saved-build APIs, separate address management, payment processing, inventory/availability updates, catalog mutation, and admin authorization are not implemented. Account demo order/build entries are not loaded from order or saved-build endpoints.

For the detailed source-based status, API inventory, risks, and prioritized roadmap, see the [Developer Guide](docs/DEVELOPER_GUIDE.md) and [Backend Inspection Report](docs/BACKEND_INSPECTION_REPORT.txt).
