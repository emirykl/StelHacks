# Reviewer

Reads every submission once, so judges start from an ordered list with a
reason for every number in it. The design is in `docs/ai-pre-review.md`.

```bash
npx tsx src/index.ts            # keep watching the review queue
npx tsx src/index.ts --once     # carry out what is queued, then stop
npm test                        # schema, total, answer handling, source order
```

## What it may do, and what it cannot

Nothing it writes decides anything. An AI score does not enter the ranking, does
not move money and never removes a project. It holds no Stellar key at all: the
constitution is read by simulation, and the only writes are to the review tables
and to the run it is carrying out.

## Where it runs

In production, `.github/workflows/reviewer.yml` drains the queue every five
minutes with `--once` and exits, the same way the indexer sweeps. It takes
`SPRINTOS_API_KEY` from the repository's Actions secrets and uses the token
GitHub issues to every workflow run, so nobody has to mint a personal one.
Locally, `npm run dev` from `backend/` starts it alongside the other services.

## The shape of a run

A judge or an organizer asks for a run from the panel, which writes a row to
`ai_review_runs`. This service picks up the oldest queued or interrupted run and:

1. reads the rubric from the frozen constitution and the valid submissions from
   `submissions`;
2. pins each repository to the commit that was current when submissions closed;
3. sends each project to SprintOS's Review API, five at a time, with the rubric,
   the repository at that commit, the demo links and the team's technical overview. **quick**
   asks for a standard review, **deep** for one that reads the source. SprintOS
   fetches the evidence and writes the answer itself;
4. validates every answer against the rubric and writes it, with the model
   SprintOS named and a SHA-256 of exactly what was sent.

The panel's progress moves with every project, and a restart loses at most the
slice in flight. Without `SPRINTOS_API_KEY` the service still runs and fails
each requested run with that reason. A run left `running` is picked up again and
the projects it already wrote are skipped.

## What is refused even when the model answers

- a criterion the rubric does not have, or one it has and the answer skipped;
- a score outside 0 to 100;
- a score above 50 with no evidence quoted, because a well written description
  must not by itself earn a high score.

A criterion SprintOS could not verify is stored without a score and named under
the missing information. It never becomes a zero: the total counts only what was
seen, the shortlist does not cut a project on it, and the collection service
builds no stand-in card from an incomplete review. A project with nothing
verified is read by hand.

A repository whose commit at the close cannot be resolved is not sent at all,
because what it holds today is not what the team submitted.

A refused answer, an error from SprintOS, and a project with no link to read are all stored as rows with a reason, never as silence.
