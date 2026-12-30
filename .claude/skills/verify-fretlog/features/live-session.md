# Live (timed) session

## Sub-features
- Start Practice, running timer, End Session
- Songs picked or created while the timer runs
- End Session dialog: songs, techniques, notes, reference URL; Save Session or Discard
- A running practice survives a page reload

## How to get to it (user POV)
Dashboard (`/`), the timer card at top left.

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run live-session`

Starts a practice, creates the song "Little Wing", jumps the browser clock 25 minutes,
reloads, ends the session and adds a technique, notes and URL. Returns:

```
ok  Start Practice starts the timer
ok  a song can be added while the timer runs; the timer shows 25 minutes
ok  a reload keeps the running practice and its song
ok  Save Session stores duration, date, song, technique, notes and URL
ok  Discard saves nothing
PASS
```

End state: one session in `GET /api/sessions` (25 minutes, today) shown under Recent
sessions; the discarded one is nowhere. Screenshots: `timer-running`, `end-session`, `saved`.

## Gotchas
- The duration is the wall clock since Start, rounded, never under 1 minute. The script
  fakes the clock (`page.clock`); a real 25 minutes behaves the same.
- The running practice lives in the browser's `localStorage` (`fretlog.practice`), not
  the server.
- The session's date is the browser's local date at the start.
