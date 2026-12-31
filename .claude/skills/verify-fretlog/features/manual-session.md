# Manual session entry

## Sub-features
- "Log manually" quick form on the dashboard
- Full form (`+ New`), with a chosen date
- Pickers: choose library songs and techniques, or create them inline

## How to get to it (user POV)
`/` left column; or `+ New` on the dashboard, `+ New Session` on `/sessions` (`/sessions/new`).

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run manual-session`

```
ok  Log manually on the dashboard saves and lists the session
ok  + New saves a past-dated session using library items
ok  API holds both, one shared song and technique; a session without minutes is refused with 400
PASS
```

End state: two sessions (45m today, 1h 30m yesterday) sharing one song and one technique.
Screenshots: `quick-log`, `new-session-form`, `both-listed`.

## Gotchas
- The full form returns to the dashboard after saving.
- The full form labels songs `Title — Artist` and techniques `Name (category)`; the
  dashboard pickers show the title or name only.
- Picker options appear only while its input has focus.
