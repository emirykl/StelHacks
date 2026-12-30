# Sealer

Sees that a hackathon in judging ends with winners.

The name is from when it held sealed scorecards. Scores never leave the judges'
panel now, so nothing is sealed any more. The contract still calls the address
it signs with the sealer, and so does every frozen constitution, so the name
stayed.

```bash
npm run once   # one walk over every hackathon
npm start      # the same, repeated
```

| When | What |
|---|---|
| Judging is open | Ask for the AI review if nobody has, and have the site send any notice that is due |
| The window has shut | Hand in the AI review's order for each track the judges left undecided |

The contract accepts that order from the one address the rules named, only after
the close, and never over a list the judges agreed on.

It runs as `.github/workflows/sealer.yml`, one walk after every indexer sweep.
`backend/clock` then closes the result and pays.
