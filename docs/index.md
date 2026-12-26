# Fretlog

A self-hosted guitar practice tracking app. Log your sessions, build a library of songs and techniques, and track your streak and practice totals — all running locally with a single command.

## Getting started

**Prerequisites:** Podman + podman-compose (or Docker + Docker Compose)

```bash
git clone https://github.com/jrmagta/fretlog.git
cd fretlog
cp .env.example .env
podman-compose up
```

Open `http://localhost:5173`.

Postgres is published on port 5435, so it can run next to another project that uses the default 5432.

To run a stable version on a server, see [Releases and deployment](deployment.md).

### HTTPS over Tailscale

With [MagicDNS and HTTPS certificates](https://tailscale.com/kb/1153/enabling-https) turned on for your tailnet, run this on the machine hosting Fretlog:

```bash
tailscale serve --bg 5173
```

Fretlog is then available to devices on your tailnet at `https://<machine>.<tailnet>.ts.net`. Run `tailscale serve reset` to remove everything this machine serves.

## Features

**Dashboard**

- Live timer — start a session, press End Session, fill in songs/techniques/notes in an overlay before saving
- Pick songs while the timer runs to read their tabs; they are already selected when you end the session
- The running timer survives a page reload
- Manual quick-log — enter date, duration, songs, techniques, notes, and a reference URL directly from the dashboard
- If saving a new session fails, saving again does not add it twice, even when the server had saved it and only its reply was lost. Changes made before trying again are saved
- Streak counter and weekly/monthly practice totals

**Session history**

- Paginated list of all sessions
- Expand a row to see songs, techniques, notes, and reference link inline
- Edit or delete any session
- If the session form cannot load the library or the session being edited, it says so and offers **Try again**; a session that did not load cannot be saved

**Song & technique library**

- Shared library used across all entry points
- Inline add, edit, and delete
- If adding from a song or technique picker fails, a message appears and the typed text is kept
- Soft-delete: removing an item hides it from the library but preserves it in historical sessions

**Song suggestions**

- Open **Suggestions** to get songs to practice. It first asks for favorite artists and genres; you can skip the questions, and change the answers later
- Songs come from the iTunes Search API, searched for your favorite artists and the artists you have practiced, most recent first. Songs added while logging a session have no artist, so they do not count until you give them one
- Chosen genres move matching songs up. With no artists at all, only songs in your genres are shown, and there may be few
- At most 10 artists are searched at a time
- Each suggestion says why it is there. **Add to library** saves it with its album and cover art; **Not for me** hides it for good
- Songs already in the library are left out. A library song with no artist hides every suggestion with the same title
- Your browser sends the artist names, or search words for your genres, to Apple

**Albums and cover art**

- Songs have an optional album and cover art, shown as a thumbnail in the Songs library
- **Find cover art** on the add and edit forms shows up to 6 results from the iTunes Search API; picking one sets the art and album, and the artist if it is blank
- The search needs no API key. Your browser sends the title and artist to Apple, and loads the images from Apple when the library is shown

**Guitar tabs**

- Attach any number of tabs to a song, as pasted text or a link, with optional tuning, capo and notes
- Adding a song opens its page, where tabs are added; select a song in the library to come back to it
- During practice, a song without tabs has a link to add one, and the timer keeps running
- Text tabs open full screen with adjustable text size, and long lines scroll sideways so the strings stay aligned
- The screen stays on while a text tab is open; browsers allow this only over HTTPS or on `localhost`

## Stack

| Layer | Technology |
|---|---|
| Frontend | React + Vite + TypeScript |
| Backend | Node.js + Express + TypeScript |
| Database | PostgreSQL |
| Infra | podman-compose |

## Development

### Running tests

**Frontend** (Vitest + React Testing Library — no database required):

```bash
cd frontend
npm install
npm test
```

**Backend** (Vitest + Supertest against a real Postgres on port 5433):

```bash
podman-compose up -d db_test
cd backend
npm install
npm test
```

### Useful commands

| Command | What it does |
|---|---|
| `podman-compose up` | Start everything |
| `podman-compose up -d db_test` | Start the test DB only |
| `podman-compose down` | Stop all services |
| `podman-compose up --build` | Rebuild after dependency changes |

### Reset the database

```bash
podman-compose exec db psql -U fretlog -d fretlog -c \
  "TRUNCATE sessions, session_songs, session_techniques, songs, techniques RESTART IDENTITY CASCADE;"
```
