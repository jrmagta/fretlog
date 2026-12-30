# Song library

## Sub-features
- Add (title, artist, album, reference URL), with `Find cover art` searching iTunes
- Edit; delete with confirm (soft delete)
- Songs can also be created inline from any session picker (see live-session, manual-session)
  and from suggestions

## How to get to it (user POV)
`Songs` link on the dashboard (`/songs`); `+ Add song`.

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run song-library`

```
ok  searched iTunes and added a song with cover art (album "<album iTunes returned>")
ok  Edit renames the song and sets its reference URL
ok  Delete soft-deletes: gone from the library, still on the old session
PASS
```

End state: the added song has a `600x600bb` `cover_art_url` and an album; after delete
`GET /api/songs/:id` is 404, `deleted_at` is set, and a session using it still shows it.
Screenshots: `cover-art-results`, `listed`, `deleted`.

## Gotchas
- The search calls `itunes.apple.com` from the browser. "Cover art lookup failed." means
  no network or Apple's per-minute limit; wait a minute and rerun.
- Adding a song jumps to its page `/songs/:id`, not back to the list.
- The form labels are not tied to their inputs, so select by placeholder; the edit form's
  title input has neither, and is the first input.
