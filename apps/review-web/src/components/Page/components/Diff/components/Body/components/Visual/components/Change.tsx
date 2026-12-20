import type { VisualKind, VisualReference } from "~/data";
import { Thing } from "./Thing";

/** One thing and how it changes: in its kind's shape, then under it what
 *  it was and what it is after, left to right as time runs (`across`), or
 *  its replacement, as a list. */
export function Change(props: {
  kind: VisualKind;
  thing: VisualReference;
  removed?: boolean;
  across?: boolean;
  rows: ReadonlyArray<{ readonly name: string; readonly text: string }>;
}) {
  return (
    <div class="visual-change">
      <span
        class={["visual-node", "visual-static", props.kind, { removed: props.removed === true }]}
      >
        <Thing description={props.thing.description} label={props.thing.label} />
      </span>
      <dl class={props.across ? "visual-change-across" : "visual-change-rows"}>
        {props.rows.map((row, at) =>
          props.across ? (
            <>
              {at > 0 ? (
                <div class="visual-change-arrow" aria-hidden="true">
                  →
                </div>
              ) : null}
              <div>
                <dt>{row.name}</dt>
                <dd>{row.text}</dd>
              </div>
            </>
          ) : (
            <>
              <dt>{row.name}</dt>
              <dd>{row.text}</dd>
            </>
          ),
        )}
      </dl>
    </div>
  );
}
