# Fretlog Dev Plan

## Stack
- Frontend: React + Vite + TypeScript
- Backend: Node.js + Express + TypeScript
- Database: PostgreSQL
- Infra: podman-compose
- Docs: MkDocs Material → GitHub Pages

## Implementation Steps

### Phase 1 — Backend

- [x] **Step 1** — `docker-compose.yml` + Postgres
  - Single `podman-compose up` starts everything
  - Named volume `pgdata` for persistence
  - Healthcheck on `db` so backend waits for ready state

- [x] **Step 2** — Backend skeleton
  - Express + TypeScript via `ts-node-dev`
  - `GET /api/health` verifies DB connectivity
  - `app.ts` exports the Express app separately from server startup (enables testing)

- [x] **Step 3** — DB migrations
  - `backend/src/migrations/001_initial.sql` runs at server startup via `migrate.ts`
  - All 5 tables: `sessions`, `songs`, `techniques`, `session_songs`, `session_techniques`
  - `songs` and `techniques` use soft-delete (`deleted_at`) to preserve session history
  - Migration is idempotent (`IF NOT EXISTS`)

- [x] **Step 4** — Sessions CRUD + tests
  - `GET /api/sessions` — paginated (limit/offset), ordered by date DESC
  - `POST /api/sessions` — create
  - `GET /api/sessions/:id` — single session
  - `PUT /api/sessions/:id` — update
  - `DELETE /api/sessions/:id` — hard delete (cascades to join tables)
  - Tests: Vitest + Supertest against a real `db_test` Postgres on port 5433

- [x] **Step 5** — Songs + Techniques CRUD + tests
  - Full CRUD for both resources
  - List/get filters out soft-deleted records
  - Delete sets `deleted_at` rather than removing the row
  - Tests cover soft-delete visibility behaviour

- [x] **Step 6** — Session ↔ Song/Technique join endpoints
  - Attach/detach songs and techniques to sessions
  - `GET /api/sessions/:id` returns full detail including linked songs and techniques
  - Duplicate attaches are idempotent (`ON CONFLICT DO NOTHING`)
  - 49/49 tests passing

- [x] **Step 7** — Stats endpoint
  - `GET /api/sessions/stats` registered before `/:id` to avoid route shadowing
  - Streak uses SQL window functions + CTE grouping; streak resets if last session > 1 day ago
  - Bug fixed: window functions cannot be used in WHERE — moved to CASE in SELECT
  - 55/55 tests passing

### Phase 2 — Frontend

- [x] **Step 8** — Frontend scaffold
  - Vite + React + TypeScript, `docker-compose.yml` frontend service on port 5173
  - Vite proxy: `/api` → `http://backend:3000` (no CORS config needed)
  - Typed fetch wrappers in `src/api/` (sessions, songs, techniques + shared types)

- [x] **Step 9** — Dashboard page
  - "Sacred Resonance" design system from DESIGN.md (Space Grotesk + Manrope, void dark, burnt orange/gold)
  - Live timer with glassmorphism card + pulsing amber glow when active
  - Stats bar: streak, week total, month total
  - Recent sessions list with tonal date strip, no borders
  - Quick-log manual entry form with ghost border inputs
  - Pure utility functions extracted to `src/utils/dates.ts` with Vitest unit tests
  - Bug fixed: date parsing now uses `.slice(0, 10)` to handle both `YYYY-MM-DD` and full ISO strings

- [x] **Step 10** — Session form
  - Full-page form at `/sessions/new` and `/sessions/:id/edit`
  - `LibraryPicker` combobox component for songs + techniques with inline creation
  - Saves the session and its songs and techniques in one request
  - react-router-dom added for navigation
  - Hostname access via `jr-pc1.jrmagta.home` — `allowedHosts` in vite.config.ts

- [x] **Step 10.5** — Frontend component tests
  - Vitest jsdom environment + React Testing Library + jest-dom
  - `LibraryPicker`: 16 tests (rendering, selection, inline creation)
  - `Dashboard`: 22 tests (data loading, session cards, quick log form, flash timing, timer with fake timers)
  - `SessionForm` create mode: 10 tests (rendering, submission, song attachment, inline creation)
  - `SessionForm` edit mode: 13 tests (loading, pre-population, update vs create, linked songs and techniques, failures)
  - 82/82 tests passing
  - Fix: fake-timer tests use `act()+fireEvent` instead of `userEvent.click` — RTL's internal polling hangs when `setInterval` is frozen by `vi.useFakeTimers()`

- [x] **Step 11** — History page
  - Paginated session list at `/sessions` (20 per page, prev/next pagination)
  - Expand row to fetch and show full detail inline (songs, techniques, notes, reference URL)
  - Edit action links to `/sessions/:id/edit`
  - Delete with inline confirmation — no browser dialog
  - Dashboard "View all sessions →" footer link added

- [x] **Step 12** — Song & Technique library pages
  - Single `Library` component at `/songs` and `/techniques`
  - Inline add form, inline row editing, inline delete confirmation
  - Items sorted alphabetically; soft-delete preserves session history
  - Nav links from Dashboard footer and History header

### Phase 3 — Docs & CI

- [x] **Step 13** — Timer end-session overlay + quick log songs/techniques
  - "End Session" button opens modal overlay instead of saving immediately
  - Overlay shows pre-filled duration (read-only), date, LibraryPicker for songs + techniques, notes, reference URL
  - "Save Session" confirms and saves; "Discard" drops the session without saving; timer resets either way
  - Manual quick-log form on Dashboard also gains songs + techniques pickers (consistent with overlay)
  - Library data loaded once at mount and shared between overlay and quick-log form
  - LibraryPicker redesigned from chips to typeahead combobox: text input filters items as you type,
    selected items shown as removable tags, "Add '…'" option appears when query has no exact match
  - 82/82 tests passing

- [x] **Step 14** — MkDocs + GitHub Actions
  - MkDocs Material (slate theme, deep-orange/amber palette)
  - `docs/index.md` — overview, features, getting started, dev commands
  - `docs/api.md` — full API reference with request/response details
  - `docs/data-model.md` — schema and design decisions (pre-existing)
  - `.github/workflows/docs.yml` — deploys to GitHub Pages via `mkdocs gh-deploy` on push to `main`
  - `mkdocs build --strict` passes cleanly

### Phase 4 — Enriched Song Model

- [ ] **Step 15** — Song model: album, cover art via iTunes
  - **Goal:** make songs more meaningful — title, artist, album, and cover art thumbnail
  - **Schema:** migration `003_songs_album_cover.sql` adds `album TEXT` and `cover_art_url TEXT`
    to `songs` (nullable, idempotent)
  - **Backend:** include `album` and `cover_art_url` in songs create/update routes and TS types
    (`Song`, `CreateSongInput`)
  - **Library page — forms:** add `Album` field alongside Title and Artist in the add and inline
    edit forms (layout TBD: third column or second row)
  - **Library page — cover art lookup:** "Find cover art" button in the add/edit form; searches
    iTunes Search API directly from the browser (supports CORS, no proxy needed):
    `GET https://itunes.apple.com/search?term={title}+{artist}&entity=song&limit=6`
    Returns up to 6 thumbnails (`artworkUrl100`; replace `100x100bb` → `600x600bb` for full res).
    User clicks a thumbnail to set `cover_art_url`; show selected art preview inline in form;
    "Clear" option if art is already set.
  - **Library page — rows:** show cover art thumbnail (small square) on left of each row when
    `cover_art_url` is set, placeholder otherwise
  - **LibraryPicker:** no changes for now — art lookup is Library page only
  - **Open questions before starting:**
    1. Form layout — Album in a third column on the same row as Title/Artist, or a second row?
    2. Art preview — inline in form before saving, or only visible in the row after save?
    3. Backend tests — extend existing song CRUD tests or just keep them passing?

### Phase 5 — E2E Testing

- [ ] **Step 16** — Playwright E2E smoke suite (issue #2, see `docs/superpowers/plans/2026-04-25-playwright-e2e.md`)

### Phase 6 — Releases

- [x] **Step 17** — Local dates (issue #10)
  - New sessions, streak and totals use the browser's local date
- [x] **Step 18** — Production image and release workflow (issue #11)
  - Root `Dockerfile`: one container serves the API and the built frontend
  - Pushing a `vX.Y.Z` tag runs CI, publishes the image to GHCR and creates a GitHub release
  - `deploy/quadlet/`: systemd units for the app, its database and a nightly dump
  - Express 5, so a failed query returns an error instead of leaving the request unanswered
  - 77 backend and 86 frontend tests passing

### Phase 7 — Guitar tabs (v1.1.0)

- [x] **Step 19** — Attach guitar tabs to songs (issue #14)
  - Migration runner applies each file once, in one transaction, recorded in `schema_migrations`
  - `002_song_tabs.sql`; tabs API under `/api/songs/:id/tabs`
  - Song page at `/songs/:id` with add, edit, delete and a full-screen tab viewer
  - Dashboard: pick songs and open their tabs while the timer runs; the timer survives a reload
  - 103 backend, 107 frontend and 6 E2E tests passing
  - The screen stays awake while a tab is open (needs HTTPS)
  - Later: auto-scroll, PDF/image/Guitar Pro files

## Key Design Decisions

- **Soft-delete** on songs/techniques preserves historical session data when library items are removed
- **`session.date` is `DATE`** (not timestamp) — simplifies streak and weekly/monthly aggregation
- **`GET /api/sessions/stats` registered before `GET /api/sessions/:id`** — Express matches top-to-bottom; `stats` must come first or it gets treated as an ID
- **Test DB on `tmpfs`** — `db_test` uses no persistent volume, so it's fast and wipes clean on restart
- **No auth in MVP1** — out of scope, single-user self-hosted app
