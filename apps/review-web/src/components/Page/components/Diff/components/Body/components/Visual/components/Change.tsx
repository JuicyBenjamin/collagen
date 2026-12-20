import type { VisualKind, VisualSpot } from "~/data";
import { Thing } from "./Thing";

/** One thing and how it changes: in its kind's shape, then under it what
 *  it was and what it is now, left to right as time runs (`across`), or what
 *  stands in its place, as a list. */
export function Change(props: {
  kind: VisualKind;
  thing: VisualSpot;
  gone?: boolean;
  across?: boolean;
  rows: ReadonlyArray<{ readonly name: string; readonly text: string }>;
}) {
  return (
    <div class="visual-change">
      <span class={["visual-node", "visual-static", props.kind, { removed: props.gone === true }]}>
        <Thing is={props.thing.is} label={props.thing.label} />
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
