/**
 * What a review is about: the event, the project, the stage, and how a
 * criterion id reads to a person.
 *
 * This file used to build the prompt as well. It no longer does — the review
 * backend takes structured input and writes its own — so what is left is the
 * vocabulary the rest of the service shares.
 */

export type Stage = "quick" | "deep";

export interface Hackathon {
  name: string;
  tagline: string | null;
  description: string | null;
  /**
   * What the organizer wrote about each criterion, by track and criterion
   * symbol, frozen at the lock. Empty for an event created before the form
   * asked, which then falls back to the criterion's name.
   */
  criteria: Record<string, Record<string, string>>;
}

export interface Project {
  teamId: number;
  track: string;
  title: string | null;
  summary: string | null;
  description: string | null;
  technicalOverview: string | null;
  repositoryUrl: string | null;
  liveUrl: string | null;
  demoVideoUrl: string | null;
  contractAddress: string | null;
}

/** A criterion id as a person reads it: `stellar_use` is "Stellar use". */
export function titleOf(id: string): string {
  const spaced = id.replace(/_/g, " ");

  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
