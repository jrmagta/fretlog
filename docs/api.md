# API Reference

All endpoints are prefixed with `/api`. The backend runs on port 3000; the Vite dev server proxies `/api` to it so the frontend uses relative paths.

## Health

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Returns `{ ok: true }` and verifies DB connectivity |

## Sessions

| Method | Path | Description |
|---|---|---|
| GET | `/api/sessions` | List sessions with linked songs + techniques, paginated |
| POST | `/api/sessions` | Create a session with its songs and techniques |
| GET | `/api/sessions/stats` | Streak, weekly total, monthly total |
| GET | `/api/sessions/:id` | Get a session with linked songs + techniques |
| PUT | `/api/sessions/:id` | Update a session with its songs and techniques |
| DELETE | `/api/sessions/:id` | Delete a session (cascades join rows) |

### `POST /api/sessions` and `PUT /api/sessions/:id`

One request saves the session and its songs and techniques in one database transaction. If any part fails, nothing is created or changed.

```json
{
  "date": "2026-04-17",
  "duration_minutes": 45,
  "notes": "Worked on barre chords",
  "reference_url": "https://example.com/lesson",
  "song_ids": [1, 4],
  "technique_ids": [2],
  "retry_key": "3f9c1b7a5e2d4c8f9a0b6d1e7c4a2f80"
}
```

| Field | Required | Description |
|---|---|---|
| `duration_minutes` | Yes | At least 1 |
| `date` | On `PUT` | `YYYY-MM-DD`. `POST` defaults to the current UTC date |
| `notes`, `reference_url` | No | `PUT` clears them when they are left out |
| `song_ids`, `technique_ids` | No | The session's complete list: `PUT` removes links that are not in it, and `[]` removes them all. When left out, `PUT` keeps the current links and `POST` adds none. Duplicates are ignored |
| `retry_key` | No | `POST` only. 1 to 100 characters that identify one new session. See [Retrying a create](#retrying-a-create) |

The request returns 400 if a list is not an array of positive integers, or names a song or technique that does not exist. It also returns 400 for a deleted one, unless the session already has it. `POST` returns 201 and `PUT` returns 200, with the session without its `songs` and `techniques`. `PUT` returns 404 if the session does not exist.

#### Retrying a create

If the reply to a `POST` is lost, the client cannot tell whether the session was saved. Send the same `retry_key` again: the server creates at most one session for each key, even when the requests arrive at the same time.

- The first request with a key creates the session.
- A later request with that key updates that session to the values it sends, and returns it with 201. `date`, when left out, and the song and technique lists, when left out, stay as they are. `notes` and `reference_url` are cleared when left out.
- If the session was deleted in between, the request creates it again.

Use a new key for each new session, and make it hard to guess or repeat, such as 16 random bytes in hex. The app does this for the timer, the quick log and the session form. The timer's key is kept with the running practice, so it survives a page reload.

### `GET /api/sessions`

Query parameters:

| Parameter | Default | Description |
|---|---|---|
| `limit` | 20 | Max records to return |
| `offset` | 0 | Number of records to skip |

Response:

```json
{
  "data": [ /* Session objects, each with songs and techniques */ ],
  "total": 42,
  "limit": 20,
  "offset": 0
}
```

Sessions are ordered newest first, by `date` and then `created_at`.

### `GET /api/sessions/stats`

!!! note
    This route is registered **before** `GET /api/sessions/:id` so Express does not treat `stats` as an ID.

Query parameters:

| Parameter | Default | Description |
|---|---|---|
| `today` | Current UTC date | The user's local date (`YYYY-MM-DD`). The streak and the weekly and monthly totals are counted from this day. Returns 400 if it isn't a valid date. |

Response:

```json
{
  "streak_days": 5,
  "week_minutes": 180,
  "month_minutes": 720
}
```

The streak resets if the most recent session is not from `today` or the day before.

### Session object

```json
{
  "id": 1,
  "date": "2026-04-17",
  "duration_minutes": 45,
  "notes": "Worked on barre chords",
  "reference_url": "https://example.com/lesson",
  "created_at": "2026-04-17T10:00:00.000Z",
  "songs": [
    { "id": 1, "title": "Blackbird", "artist": "The Beatles", "reference_url": null }
  ],
  "techniques": [
    { "id": 2, "name": "Fingerpicking", "category": "right hand", "reference_url": null }
  ]
}
```

`songs` and `techniques` are included on `GET /api/sessions` and `GET /api/sessions/:id`, not on the `POST` and `PUT` responses. Each is an empty array when the session has none. Songs are sorted by title and techniques by name. Ones that were later deleted from the library are still included.

## Session ↔ Song/Technique attachments

These change one link at a time. To save a session together with its links, send `song_ids` and `technique_ids` in the session request.

| Method | Path | Description |
|---|---|---|
| POST | `/api/sessions/:id/songs/:songId` | Attach a song to a session (idempotent) |
| DELETE | `/api/sessions/:id/songs/:songId` | Detach a song from a session |
| POST | `/api/sessions/:id/techniques/:techId` | Attach a technique to a session (idempotent) |
| DELETE | `/api/sessions/:id/techniques/:techId` | Detach a technique from a session |

Duplicate attaches use `ON CONFLICT DO NOTHING` — safe to call multiple times.

## Songs

| Method | Path | Description |
|---|---|---|
| GET | `/api/songs` | List active (non-deleted) songs |
| POST | `/api/songs` | Create a song |
| GET | `/api/songs/:id` | Get a song |
| PUT | `/api/songs/:id` | Update a song |
| DELETE | `/api/songs/:id` | Soft-delete a song |

### Song object

```json
{
  "id": 1,
  "title": "Blackbird",
  "artist": "The Beatles",
  "album": "The White Album",
  "cover_art_url": "https://example.com/cover.jpg",
  "reference_url": "https://example.com/tab",
  "created_at": "2026-04-01T00:00:00.000Z"
}
```

`POST /api/songs` and `PUT /api/songs/:id` body: `{ "title": "...", "artist": "...", "album": "...", "cover_art_url": "...", "reference_url": "..." }` — only `title` is required. `PUT` clears the fields that are left out.

Soft-delete sets `deleted_at`; the row is excluded from list/get responses but join rows in `session_songs` are preserved.

## Tabs

A song can have any number of guitar tabs.

| Method | Path | Description |
|---|---|---|
| GET | `/api/songs/:id/tabs` | List a song's tabs, oldest first |
| POST | `/api/songs/:id/tabs` | Add a tab |
| PUT | `/api/songs/:id/tabs/:tabId` | Replace a tab; fields left out are cleared |
| DELETE | `/api/songs/:id/tabs/:tabId` | Delete a tab permanently |

All four return 404 if the song doesn't exist or has been deleted.

### Tab object

```json
{
  "id": 3,
  "song_id": 1,
  "name": "Intro",
  "content": "e|--0--1--|\nB|--1--1--|",
  "url": null,
  "tuning": "Drop D",
  "capo": 2,
  "notes": "Slowly",
  "created_at": "2026-12-24T00:00:00.000Z"
}
```

`POST` and `PUT` need a `name` and exactly one of `content` (pasted text) or `url` (an `http` or `https` link). `tuning`, `capo` (0 to 24) and `notes` are optional. Anything else returns 400. A request can be up to 1 MB.

## Suggestions

The app picks the songs in the browser: it searches the iTunes Search API directly, and uses these endpoints for what the server remembers.

| Method | Path | Description |
|---|---|---|
| GET | `/api/suggestions/context` | Preferences, practiced artists and dismissed songs |
| PUT | `/api/suggestions/preferences` | Save the answers to the preference questions |
| POST | `/api/suggestions/dismissed` | Remember a song marked **Not for me** |

### `GET /api/suggestions/context`

```json
{
  "preferences": { "artists": ["Muse"], "genres": ["Rock"] },
  "history_artists": [{ "artist": "Blur", "last_practiced": "2026-05-02" }],
  "dismissed": [{ "title": "Creep", "artist": "Radiohead" }]
}
```

`preferences` is `null` until the questions are answered or skipped. `history_artists` are the artists of songs in any session, most recently practiced first, including songs since deleted from the library.

### `PUT /api/suggestions/preferences`

Body: `{ "artists": [...], "genres": [...] }`. Both are required, and each holds up to 20 names of up to 100 characters. Names are trimmed, and blanks and repeats (ignoring case) are dropped. Empty lists record that the questions were skipped. Returns the saved preferences, or 400.

### `POST /api/suggestions/dismissed`

Body: `{ "title": "...", "artist": "..." }`, both required. Returns 204, also when the song was already dismissed.

## Techniques

| Method | Path | Description |
|---|---|---|
| GET | `/api/techniques` | List active (non-deleted) techniques |
| POST | `/api/techniques` | Create a technique |
| GET | `/api/techniques/:id` | Get a technique |
| PUT | `/api/techniques/:id` | Update a technique |
| DELETE | `/api/techniques/:id` | Soft-delete a technique |

### Technique object

```json
{
  "id": 2,
  "name": "Fingerpicking",
  "category": "right hand",
  "reference_url": null,
  "created_at": "2026-04-01T00:00:00.000Z"
}
```

`POST /api/techniques` body: `{ "name": "...", "category": "...", "reference_url": "..." }` — only `name` is required.
