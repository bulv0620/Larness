import { type GitGraphRow, LANE_WIDTH, laneColorClass } from "./gitGraph";

const DOT_SIZE = 6;

/**
 * One row of the commit graph. Purely decorative: the row button below still
 * carries the accessible name, and the merge badge still carries the meaning.
 *
 * The SVG uses a fixed horizontal extent (so lane x-coordinates are real
 * pixels) and a normalised vertical extent (so the drawing follows whatever
 * height the row ends up with). It is absolutely positioned on purpose: an
 * SVG with a `viewBox` but no definite parent height falls back to its
 * intrinsic aspect ratio, which used to stretch every row to 100px. The dot is
 * HTML rather than an SVG circle because that vertical scaling would squash it
 * into an ellipse.
 */
export function GitGraphCell({ row, lanes }: { row: GitGraphRow; lanes: number }) {
  if (lanes <= 0) return null;
  const width = lanes * LANE_WIDTH;
  const center = (lane: number) => lane * LANE_WIDTH + LANE_WIDTH / 2;
  const dot = center(row.lane);
  const stroke = {
    stroke: "currentColor",
    strokeWidth: 1.5,
    fill: "none",
    vectorEffect: "non-scaling-stroke",
  } as const;

  return (
    <span
      aria-hidden="true"
      data-testid="git-graph"
      data-lane={row.lane}
      data-lanes={lanes}
      // The row button has no vertical padding: the cell stretches to the full
      // row, so adjacent rows meet edge to edge and the lanes look continuous.
      className="relative shrink-0 self-stretch"
      style={{ width }}
    >
      <svg
        viewBox={`0 0 ${width} 100`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
        focusable="false"
      >
        {row.through.map((lane) => (
          <path
            key={`through-${lane}`}
            d={`M ${center(lane)} 0 L ${center(lane)} 100`}
            className={laneColorClass(lane)}
            {...stroke}
          />
        ))}
        {row.incoming.map((lane) => (
          <path
            key={`in-${lane}`}
            d={`M ${center(lane)} 0 C ${center(lane)} 50, ${dot} 50, ${dot} 50`}
            className={laneColorClass(lane)}
            {...stroke}
          />
        ))}
        {row.outgoing.map((lane) => (
          <path
            key={`out-${lane}`}
            d={`M ${dot} 50 C ${dot} 50, ${center(lane)} 50, ${center(lane)} 100`}
            className={laneColorClass(lane)}
            {...stroke}
          />
        ))}
      </svg>
      <span
        className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-current ${laneColorClass(row.lane)}`}
        style={{ left: dot, width: DOT_SIZE, height: DOT_SIZE }}
      />
    </span>
  );
}
