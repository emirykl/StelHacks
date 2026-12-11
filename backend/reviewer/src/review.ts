import { rulesOf, type Criterion } from "./chain.js";
import { settings } from "./config.js";
import {
  alreadyReviewed,
  failed,
  finished,
  hackathonOf,
  progressed,
  projectsOf,
  started,
  write,
  type Run,
} from "./db.js";
import { commitAt, factsOf, repositoryOf, unpack } from "./github.js";
import { ended, outcomes, submit, type Request } from "./sprintos.js";
import type { Evidence, Hackathon, Project } from "./prompt.js";
import { readSelected, select, walk } from "./source.js";

/**
 * One run, from the queue to the last review written.
 *
 * In slices: each slice is read from GitHub, sent as one batch, and written
 * before the next is read. The panel's progress moves with every slice, and a
 * restart loses at most the one in flight.
 */
export async function carryOut(run: Run): Promise<void> {
  try {
    const [rules, hackathon, projects, done] = await Promise.all([
      rulesOf(run.contractId),
      hackathonOf(run.contractId),
      projectsOf(run.contractId, run.teams),
      alreadyReviewed(run),
    ]);

    const waiting = projects.filter((project) => !done.has(project.teamId));
    let count = projects.length - waiting.length;

    await started(run, projects.length, settings.model);
    console.log(`${run.contractId}: ${run.stage} review of ${waiting.length} of ${projects.length} projects`);

    const closedAt = new Date(rules.submissionClosesAt * 1000);

    for (let from = 0; from < waiting.length; from += settings.chunk) {
      const slice = waiting.slice(from, from + settings.chunk);
      const prepared = await Promise.all(
        slice.map((project) =>
          prepare(run, hackathon, project, rules.tracks.get(project.track) ?? [], closedAt),
        ),
      );

      /* The panel's count moves with every project rather than with every
         slice. A slice is twenty five projects by default, so without this a
         judge watching a run of twenty sees nothing move until it is over. */
      const before = count;
      const batchId = await submit(prepared.map((one) => one.request), (completed) =>
        progressed(run, before + completed, null),
      );
      /* `done` must not go backwards: every project in this slice is finished
         by the time submit resolves, so the batch id is recorded against that
         count rather than against the one the slice started from. */
      await progressed(run, before + prepared.length, batchId);
      await ended(batchId);

      const byId = new Map(prepared.map((one) => [one.request.id, one]));
      const results = await outcomes(batchId, (id) => byId.get(id)?.request.criteria ?? []);

      for (const one of prepared) {
        await write({
          run,
          teamId: one.project.teamId,
          outcome: results.get(one.request.id) ?? { status: "failed", why: "the batch returned no result" },
          inputHash: null,
          commitSha: one.commitSha,
          unread: one.unread,
          model: settings.model,
        });
      }

      count += slice.length;
      await progressed(run, count, null);
    }

    await finished(run);
    console.log(`${run.contractId}: ${run.stage} review finished`);
  } catch (thrown) {
    const why = thrown instanceof Error ? thrown.message : String(thrown);

    console.error(`${run.contractId}: ${run.stage} review failed: ${why}`);
    await failed(run, why);
  }
}

interface Prepared {
  project: Project;
  request: Request;
  commitSha: string | null;
  unread: string[];
}

/**
 * One project's request.
 *
 * A repository that cannot be read does not stop the project from being
 * reviewed — `sprintos.ts` reports "no repository or demo link" as a failed
 * outcome for that one project rather than this function throwing, the same
 * posture `evidenceFor` below already has.
 *
 * CHANGED from the Anthropic-backed version: no system/user prompt is built
 * here anymore — SprintOS's API takes structured input (criteria, evidence
 * links, a free-text note) and does its own evidence fetching and prompt
 * construction internally. `evidenceFor`/`commitAt`/`unpack`/`walk`/`select`
 * below are therefore unused by this path; kept only so `unread`/`commitSha`
 * still get recorded for the panel exactly as before. If source reading is
 * fully handed to SprintOS, this function can drop them and go straight to
 * building the request.
 */
async function prepare(
  run: Run,
  hackathon: Hackathon,
  project: Project,
  criteria: readonly Criterion[],
  closedAt: Date,
): Promise<Prepared> {
  const evidence = await evidenceFor(run, project, closedAt);

  return {
    project,
    request: {
      id: String(project.teamId),
      stage: run.stage,
      project,
      hackathon,
      criteria,
    },
    commitSha: evidence.kind === "none" ? null : evidence.kind === "facts" ? evidence.facts.commitSha : evidence.commitSha,
    unread: evidence.kind === "source" ? evidence.unread : [],
  };
}

async function evidenceFor(run: Run, project: Project, closedAt: Date): Promise<Evidence> {
  const repo = repositoryOf(project.repositoryUrl);

  if (repo === null) {
    return {
      kind: "none",
      why: project.repositoryUrl === null ? "the team gave no repository" : "the repository is not a public GitHub link",
    };
  }

  try {
    const sha = await commitAt(repo, closedAt);

    if (run.stage === "quick") {
      return { kind: "facts", facts: await factsOf(repo, sha) };
    }

    const unpacked = await unpack(repo, sha);

    try {
      const chosen = select(await walk(unpacked.root), settings.deepChars);

      return {
        kind: "source",
        commitSha: sha,
        files: await readSelected(unpacked.root, chosen.read),
        unread: chosen.unread,
      };
    } finally {
      await unpacked.done();
    }
  } catch (thrown) {
    return {
      kind: "none",
      why: `the repository could not be read (${thrown instanceof Error ? thrown.message : String(thrown)})`,
    };
  }
}
