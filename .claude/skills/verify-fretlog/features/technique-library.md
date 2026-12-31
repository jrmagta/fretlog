# Technique library

## Sub-features
- Add (name, category, reference URL), edit, delete with confirm (soft delete)
- Inline creation from session pickers (see live-session, manual-session)

## How to get to it (user POV)
`Techniques` link on the dashboard (`/techniques`); `+ Add technique`.

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run technique-library`

```
ok  two techniques added, listed by name
ok  Edit renames a technique
ok  Delete soft-deletes: gone from the library, still on the old session
PASS
```

End state: `GET /api/techniques` matches the list; a deleted technique has `deleted_at`
set and stays on sessions that used it. Screenshots: `added`, `deleted`.

## Gotchas
- Select form inputs by placeholder (labels are not tied to inputs).
