import type { VisualKind, VisualSpot } from "~/data";
import { Thing } from "./Thing";

/** One thing and how it changes: in its kind's shape, then what it was or
 *  who could before, and what it is now. */
export function Change(props: {
  kind: VisualKind;
  thing: VisualSpot;
  gone?: boolean;
  rows: ReadonlyArray<{ readonly name: string; readonly text: string }>;
}) {
  return (
    <div class="visual-change">
      <span class={["visual-node", "visual-static", props.kind, { removed: props.gone === true }]}>
        <Thing is={props.thing.is} label={props.thing.label} />
      </span>
      <dl class="visual-change-rows">
        {props.rows.map((row) => (
          <>
            <dt>{row.name}</dt>
            <dd>{row.text}</dd>
          </>
        ))}
      </dl>
    </div>
  );
}
