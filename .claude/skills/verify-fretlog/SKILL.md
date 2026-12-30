---
name: verify-fretlog
description: Start an isolated fretlog (guitar practice tracker, React web UI + Express API + Postgres) and prove a change by driving it in a real browser. Use when verifying sessions, the timer, history, songs, techniques, tabs, suggestions or practice totals in the running app.
---

# Verify fretlog

The surface is the web UI. `verify.sh` runs the repo's own `docker-compose.yml`
(db, backend, frontend) under its own project name, on free loopback ports, with an
empty database. A `podman-compose up` you already have on 3000/5173/5435, and its
data, is left alone.

Needs `podman`, `podman-compose`, `node`, `curl`, and the internet (first run, and
the two iTunes features). Run every command from the repo root.

## Launch

```bash
.claude/skills/verify-fretlog/verify.sh up
```

Ready when it prints `ready: web http://localhost:<port> api …`, after both
`/api/health` and the frontend's `/api` proxy answer. Migrations run when the backend
starts. The first run installs Playwright and Chromium into `~/.cache/verify-fretlog`.
`backend/src` and `frontend/src` are mounted into the containers, and edits there reload
by themselves: the backend restarts, so wait for `/api/health` (or run `doctor`) before
driving, and Vite serves the new frontend code. Run `down` then `up` only for what is not
mounted, such as `package.json`, a `Dockerfile` or `vite.config.ts`.

## Doctor

Read-only. Run it first whenever something looks off.

```bash
.claude/skills/verify-fretlog/verify.sh doctor
```

`healthy: <url> (commit …)` means: the three containers of this checkout's project are
up, the web port is theirs, the backend serves this checkout's source, the API reaches
the database, and the frontend proxies to it. Any other output says which check failed.

## Drive

One script per page in [features/](features/README.md):

```bash
.claude/skills/verify-fretlog/verify.sh drive live-session
```

It prints `ok  <claim>` for each thing it proved, then `PASS`. A failure prints `FAIL`,
saves `*-failure.png` and exits non-zero. **Every drive empties the instance's
database first**, so do not keep hand-made data in it.

For a recorded or one-shot proof, `run` does up, doctor, the named drives and down:

```bash
.claude/skills/verify-fretlog/verify.sh run live-session
```

To poke by hand, `up` and open the printed web URL. `/tmp/fretlog_verify_<id>/env`
has the URLs. For a new journey, copy a script in `drive/`: `lib.mjs` gives `page`,
`pick` (the song/technique pickers), `api`, `sql`, `shot` and `ok`.

## Evidence

Proof goes to `$YAGURA_EVIDENCE/<feature>/` when yagura sets it, else
`$VERIFY_EVIDENCE/<feature>/`, else `/tmp/verify-fretlog-evidence/<feature>/`:
numbered screenshots and `transcript.txt`. A rerun into the same folder overwrites them.

Standards: act through the UI as a user would; check the result both on screen and
through the API or database. The scripts call the API only to set up preconditions and
to read results back. Nothing is mocked, iTunes included.

## Cleanup

```bash
.claude/skills/verify-fretlog/verify.sh down
```

Removes this project's containers, volume, network and images, and its state in
`/tmp/fretlog_verify_<id>`. Evidence stays. `run` does this itself, even on failure.
If `up` fails halfway, run `down` before trying again.

## Other checks

Unit, API and Playwright e2e tests are not replaced by this: see `README.md` and
`.github/workflows/ci.yml`.
