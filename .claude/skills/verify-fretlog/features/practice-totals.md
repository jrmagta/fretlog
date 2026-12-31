# Streak and practice totals

## Sub-features
- Day streak, minutes this week (from Monday), minutes this month

## How to get to it (user POV)
The dashboard header (`/`).

## Driving it with Playwright (verify.sh)
`.claude/skills/verify-fretlog/verify.sh run practice-totals`

Seeds sessions 0, 1, 2, 10 and 40 days ago through the API.

```
ok  streak 3, week <h m>, month <h m>
PASS
```

End state: the header and `GET /api/sessions/stats?today=YYYY-MM-DD` agree with the sums
of the seeded sessions that fall in this week and month. Screenshot: `totals`.

## Gotchas
- Week and month sums depend on the day you run it; the script works them out from
  the date. Do not run it across midnight.
- A streak counts if the latest session is today or yesterday.
