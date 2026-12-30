# Session history: expand, edit, delete

## Sub-features
- Paginated list, 20 a page, newest date first
- Expand a row for its detail
- Edit (date, duration, songs, techniques, notes, URL)
- Delete with a confirm step

## How to get to it (user POV)
`View all sessions →` on the dashboard (`/sessions`). Edit is `/sessions/:id/edit`.

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run history-edit-delete`

Seeds 22 sessions through the API, then:

```
ok  history lists 22 sessions on 2 pages of 20
ok  a row expands to its detail
ok  Edit changes duration, notes, URL, songs and techniques
ok  Cancel keeps the session
ok  Yes, delete removes the session and its links, not the songs
PASS
```

End state: the edited values read back from `GET /api/sessions/:id`; after delete it
returns 404, has no `session_songs` or `session_techniques` rows, and both songs remain.
Screenshots: `expanded`, `edit-form`, `confirm-delete`, `deleted`.

## Gotchas
- Saving an edit lands on the dashboard, not back on history.
- Session delete is permanent (songs and techniques are only ever soft-deleted).
