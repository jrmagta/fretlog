# Data Model

## Overview

Fretlog has eight main tables. Sessions are the core entity. Songs and techniques are library items that get linked to sessions via join tables. Both songs and techniques support soft-delete so that historical session data is never broken.

## Tables

### `sessions`

A single practice session.

| Column | Type | Notes |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `date` | `DATE` | Day of practice (not a timestamp) |
| `duration_minutes` | `INTEGER` | Length of the session |
| `notes` | `TEXT` | Free-form notes, optional |
| `reference_url` | `TEXT` | Optional link (e.g. lesson, tab) |
| `created_at` | `TIMESTAMPTZ` | Record creation time |
| `retry_key` | `TEXT` | Unique. Set by the client that created the session, so that [a retry](api.md#retrying-a-create) does not create another. Optional |

### `songs`

A reusable library of songs.

| Column | Type | Notes |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `title` | `TEXT` | Required |
| `artist` | `TEXT` | Optional |
| `album` | `TEXT` | Optional |
| `cover_art_url` | `TEXT` | Optional link to the cover image, which stays on the site that hosts it |
| `reference_url` | `TEXT` | Optional link (e.g. tab, YouTube) |
| `created_at` | `TIMESTAMPTZ` | Record creation time |
| `deleted_at` | `TIMESTAMPTZ` | Soft-delete timestamp; `NULL` means active |

### `song_tabs`

Guitar tabs belonging to a song. Each holds either pasted text or a link; a check constraint requires exactly one.

| Column | Type | Notes |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `song_id` | `INTEGER` | FK → `songs(id)`, cascades on song delete |
| `name` | `TEXT` | Required (e.g. "Intro") |
| `content` | `TEXT` | Pasted tab text |
| `url` | `TEXT` | Link to a tab on another site |
| `tuning` | `TEXT` | Optional |
| `capo` | `INTEGER` | Optional fret number |
| `notes` | `TEXT` | Optional |
| `created_at` | `TIMESTAMPTZ` | Record creation time |

### `techniques`

A reusable library of techniques (e.g. "fingerpicking", "barre chords").

| Column | Type | Notes |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `name` | `TEXT` | Required |
| `category` | `TEXT` | Optional grouping (e.g. "rhythm", "theory") |
| `reference_url` | `TEXT` | Optional link |
| `created_at` | `TIMESTAMPTZ` | Record creation time |
| `deleted_at` | `TIMESTAMPTZ` | Soft-delete timestamp; `NULL` means active |

### `session_songs`

Join table linking sessions to songs.

| Column | Type | Notes |
|---|---|---|
| `session_id` | `INTEGER` | FK → `sessions(id)`, cascades on session delete |
| `song_id` | `INTEGER` | FK → `songs(id)`, no cascade |

### `session_techniques`

Join table linking sessions to techniques.

| Column | Type | Notes |
|---|---|---|
| `session_id` | `INTEGER` | FK → `sessions(id)`, cascades on session delete |
| `technique_id` | `INTEGER` | FK → `techniques(id)`, no cascade |

### `suggestion_preferences`

The answers to the song suggestion questions. It holds at most one row, because there are no user accounts.

| Column | Type | Notes |
|---|---|---|
| `id` | `BOOLEAN` | Primary key, always `TRUE` |
| `artists` | `TEXT[]` | Favorite artists |
| `genres` | `TEXT[]` | Favorite genres, named as iTunes names them |

### `dismissed_suggestions`

Suggested songs marked **Not for me**. Title and artist are unique together, ignoring case.

| Column | Type | Notes |
|---|---|---|
| `id` | `SERIAL` | Primary key |
| `title` | `TEXT` | As iTunes listed it |
| `artist` | `TEXT` | As iTunes listed it |
| `dismissed_at` | `TIMESTAMPTZ` | When it was dismissed |

## Migrations

The backend runs the files in `backend/src/migrations/` in name order when it starts, and records each one in `schema_migrations` so that it runs only once. They share one transaction: if one fails, the database stays as it was and the backend doesn't start.

To change the schema, add a new numbered file. Don't edit one that has been released.

## Key Design Decisions

**Soft-delete on songs and techniques** — Setting `deleted_at` hides an item from the library UI without removing it from the database. This preserves `session_songs` and `session_techniques` rows, so historical sessions continue to show the songs and techniques that were practiced.

**Cascade only on session delete** — Deleting a session removes its join rows. Deleting a song or technique does *not* remove join rows, by design.

**`date` is `DATE`, not `TIMESTAMPTZ`** — Sessions record which day you practiced, not the exact moment. This simplifies streak and weekly/monthly aggregation queries.

**Tabs are deleted for good** — Sessions record the song that was practiced, not the tab, so no history depends on a tab. Soft-deleting a song hides its tabs with it.
