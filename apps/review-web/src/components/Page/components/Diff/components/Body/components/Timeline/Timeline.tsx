import { createMemo, For } from "solid-js";
import type { Decision, Fork, Hunk, Unit } from "~/data";
import { pointsOf, spotOf } from "./points";
import { Point } from "./components/Point";

/** The review read by its input, not its output: every decision and fork in
 *  the road, one point each down a line — its summary first, how it came to
 *  be on a click — and the readers' forks branching off wherever they would
 *  have gone another way. */
export function Timeline(props: { decisions: ReadonlyArray<Decision>; forks: ReadonlyArray<Fork>; units: ReadonlyArray<Unit>; hunks: ReadonlyMap<string, Hunk> }) {
  const points = createMemo(() => pointsOf(props.decisions, props.forks));
  return (
    <ul class="timeline timeline-vertical timeline-compact timeline-snap-icon decision-timeline">
      {/* by id: the data is read again whenever the review moves, and a point
          the reader opened, or a fork half written, stays as it is */}
      <For each={points()} keyed={(point) => point.id}>
        {(point, index) => <Point point={point()} spot={spotOf(point(), props.units, props.hunks)} first={index() === 0} last={index() === points().length - 1} />}
      </For>
    </ul>
  );
}
