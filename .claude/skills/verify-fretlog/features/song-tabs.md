# Song tabs

## Sub-features
- Add a tab as pasted text or a link, with tuning, capo and notes
- Full-screen viewer with larger and smaller text
- Open a song's tabs from a running practice
- Edit, delete

## How to get to it (user POV)
Click a song title on `/songs` (`/songs/:id`); or Start Practice and pick the song under
"Songs to practice".

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run song-tabs`

```
ok  a pasted tab and a link tab are saved
ok  the viewer shows the tab as pasted, enlarges text and closes
ok  the tab opens from the running practice, with the elapsed time
ok  a tab can be renamed and deleted
PASS
```

End state: `GET /api/songs/:id/tabs` holds the text exactly as typed; after edit and
delete it lists only "Intro riff". Screenshots: `tabs`, `viewer`, `viewer-while-practising`.

## Gotchas
- A tab is text or a link, never both. Link tabs open in a new browser tab, with no viewer.
- The open tab is in the URL (`?tab=ID`), so Back closes the viewer.
- Font size is remembered in `localStorage`.
