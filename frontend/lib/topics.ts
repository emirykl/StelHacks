/** How many topics the filter row offers. One row, however many events exist. */
export const TOPIC_LIMIT = 8;

/**
 * The most used topics, most used first, ties by name.
 *
 * A row of every topic ever typed wraps into a wall once there are a hundred
 * hackathons, and the long tail is mostly one off words. The search box still
 * finds an event by any word in its name.
 */
export function topTopics(used: ReadonlyMap<string, number>, limit = TOPIC_LIMIT): string[] {
  return [...used.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([tag]) => tag);
}
