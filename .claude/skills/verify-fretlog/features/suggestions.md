# Song suggestions

## Sub-features
- Preferences: favorite artists (one per line) and genres, or Skip
- Up to 12 iTunes suggestions with a reason each
- Add to library; Not for me (remembered)

## How to get to it (user POV)
`Suggestions` link on the dashboard (`/suggestions`). The first visit asks for preferences.

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run suggestions`

Favorite artist Oasis, genre Rock:

```
ok  <2 to 12> suggestions, each with a reason; first is "<title> by Oasis"
ok  Add to library saves the song with its cover art
ok  Not for me and the preferences survive a reload
PASS
```

End state: the picked song is in `GET /api/songs` with cover art; preferences and one
dismissed song are in `GET /api/suggestions/context`; neither pick is offered again.
Screenshots: `suggestions`, `after-reload`.

## Gotchas
- Real iTunes results change, so titles differ between runs. The e2e test
  `e2e/tests/suggestions.spec.ts` fakes iTunes when you need fixed results.
- "Could not reach iTunes" or "Some iTunes searches failed" is usually Apple's rate limit.
- Artists from logged sessions are searched too, not only favorites.
