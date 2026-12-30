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
import { commitAt, repositoryOf } from "./github.js";
import { available, BACKEND, ended, outcomes, submit, type Request } from "./sprintos.js";
import type { Hackathon, Project } from "./prompt.js";

/**
 * One run, from the queue to the last review written.
 *
 * In slices: each slice has its commits pinned, is reviewed by SprintOS a few
 * projects at a time, and is written before the next slice starts. The panel's
 * progress moves with every project, and a restart loses at most the slice in
 * flight.
 */
export async function carryOut(run: Run): Promise<void> {
  /* Said once, before any work, rather than discovered as a wall of 401s
     against every project. The run is marked failed with the reason a person
     can act on: the AI review needs a key this deployment was never given. */
  if (!available()) {
    await failed(run, "the AI review is not configured: SPRINTOS_API_KEY is not set for this deployment");
    return;
  }

  try {
    const [rules, hackathon, projects, done] = await Promise.all([
      rulesOf(run.contractId),
      hackathonOf(run.contractId),
      projectsOf(run.contractId, run.teams),
      alreadyReviewed(run),
    ]);

    const waiting = projects.filter((project) => !done.has(project.teamId));
    let count = projects.length - waiting.length;

    await started(run, projects.length, BACKEND);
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
        const outcome = results.get(one.request.id) ?? {
          status: "failed" as const,
          why: "the batch returned no result",
        };

        await write({
          run,
          teamId: one.project.teamId,
          outcome,
          /* Taken from the review rather than from this service's settings: a
             row that names a model which did not write it is worse than one
             that names none, because it reads as a fact. */
          inputHash: outcome.status === "reviewed" ? (outcome.inputHash ?? null) : null,
          commitSha: one.commitSha,
          unread: one.unread,
          model: outcome.status === "reviewed" ? (outcome.model ?? BACKEND) : BACKEND,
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
 * The backend fetches the evidence itself from the links it is given, so this
 * builds no prompt and reads no source. What it still does is pin the commit:
 * the panel shows which revision was judged, and that has to be the one that
 * stood when submissions closed rather than whatever the default branch holds
 * by the time a judge presses the button.
 *
 * A repository that cannot be read does not stop the project from being
 * reviewed. It is recorded with no commit and its address is not sent, because
 * the code it holds today is not what the team submitted. The backend says so
 * for that one project rather than this function throwing and taking the slice
 * with it.
 */
async function prepare(
  run: Run,
  hackathon: Hackathon,
  project: Project,
  criteria: readonly Criterion[],
  closedAt: Date,
): Promise<Prepared> {
  const commitSha = await commitPinnedAt(project, closedAt);

  return {
    project,
    request: {
      id: String(project.teamId),
      stage: run.stage,
      project,
      hackathon,
      criteria,
      commitSha,
    },
    commitSha,
    /* Nothing is read here to be left unread. When the backend could not read
       all of a repository it says so in the review itself. */
    unread: [],
  };
}

/** The revision that stood when submissions closed, or null if it cannot be resolved. */
async function commitPinnedAt(project: Project, closedAt: Date): Promise<string | null> {
  const repo = repositoryOf(project.repositoryUrl);

  if (repo === null) return null;

  try {
    return await commitAt(repo, closedAt);
  } catch {
    /* A repository that will not answer is not a reason to skip the project:
       the backend still has the other links, and the review records what it
       could and could not see. */
    return null;
  }
}
