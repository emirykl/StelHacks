import { BRIGHT, HEIGHT, MID, NAVY, SILHOUETTE, WIDTH } from "./sprintos-fox-paths";

const ASPECT = WIDTH / HEIGHT;

/**
 * SprintOS's mark, drawn inline.
 *
 * Inline rather than an `<img>` so it inherits the button's own colours when a
 * surface demands it, and so it is one fewer request on a page a judge is
 * watching tick along. The colours are SprintOS's, not this platform's: the
 * mark is somebody else's and should look it.
 */
export function SprintOsFox({
  size = 20,
  className = "",
  spinning = false,
}: {
  size?: number;
  className?: string;
  /** Turns the mark into the live indicator while a review is running. */
  spinning?: boolean;
}) {
  return (
    <svg
      className={`${spinning ? "sprintos-fox-live " : ""}${className}`.trim()}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={Math.round(size * ASPECT)}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <path d={SILHOUETTE} fillRule="evenodd" fill="#D9360B" />
      <path d={MID} fillRule="evenodd" fill="#FF5A12" />
      <path d={BRIGHT} fillRule="evenodd" fill="#FF7A1E" />
      <path d={NAVY} fillRule="evenodd" fill="#22303A" />
    </svg>
  );
}
