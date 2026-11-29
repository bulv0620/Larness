import { type GitGraphRow, LANE_WIDTH, laneColorClass } from "./gitGraph";

const DOT_SIZE = 6;

/** Same 1.5px hairline for the row graph and the rail under an expanded row. */
const STROKE = {
  stroke: "currentColor",
  strokeWidth: 1.5,
  fill: "none",
  vectorEffect: "non-scaling-stroke",
} as const;

/** Column centre in pixels; the dot, the row paths and the rail all share it. */
const center = (lane: number) => lane * LANE_WIDTH + LANE_WIDTH / 2;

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
  const dot = center(row.lane);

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
            {...STROKE}
          />
        ))}
        {row.incoming.map((lane) => (
          <path
            key={`in-${lane}`}
            d={`M ${center(lane)} 0 C ${center(lane)} 50, ${dot} 50, ${dot} 50`}
            className={laneColorClass(lane)}
            {...STROKE}
          />
        ))}
        {row.outgoing.map((lane) => (
          <path
            key={`out-${lane}`}
            d={`M ${dot} 50 C ${dot} 50, ${center(lane)} 50, ${center(lane)} 100`}
            className={laneColorClass(lane)}
            {...STROKE}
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

/** Lanes still open below the row: they cross it untouched or leave the dot. */
export function descendingLanes(row: GitGraphRow): number[] {
  return [...new Set([...row.through, ...row.outgoing])].sort((a, b) => a - b);
}

/**
 * Lanes that continue under an expanded commit. The file list is rendered
 * between this row and the next one, so without the rail every lane would stop
 * at the row's bottom edge and reappear below the files.
 *
 * It is an overlay: absolutely positioned on top of the file rows' left
 * padding, so it never takes width from a path and never changes row heights.
 * `left-1.5` matches the commit row's `px-1.5`, so the columns line up with the
 * graph cell above. The outer span is rendered even when no lane descends, so
 * the DOM shape and position stay stable.
 */
export function GitGraphRail({ row, lanes }: { row: GitGraphRow; lanes: number }) {
  if (lanes <= 0) return null;
  const width = lanes * LANE_WIDTH;
  const columns = descendingLanes(row);

  return (
    <span
      aria-hidden="true"
      data-testid="git-graph-rail"
      data-lanes={lanes}
      data-columns={columns.join(",")}
      className="pointer-events-none absolute inset-y-0 left-1.5"
      style={{ width }}
    >
      {columns.length ? (
        <svg
          viewBox={`0 0 ${width} 100`}
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
          focusable="false"
        >
          {columns.map((lane) => (
            <path
              key={lane}
              d={`M ${center(lane)} 0 L ${center(lane)} 100`}
              className={laneColorClass(lane)}
              {...STROKE}
            />
          ))}
        </svg>
      ) : null}
    </span>
  );
}
