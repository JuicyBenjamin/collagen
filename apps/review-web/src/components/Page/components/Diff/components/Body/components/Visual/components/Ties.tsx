import { Show } from "solid-js";
import { readCode, readDecision } from "../../../read";

/** A part's ties: its code, a click away, and its decision, a click to it
 *  on the Timeline. */
export function Ties(props: {
  code: ReadonlyArray<string>;
  decision?: { readonly id: string; readonly title: string };
}) {
  // the code opens at the part's first file; the rest are named on hover
  const files = () => [...new Set(props.code.map((where) => where.replace(/:\d.*$/, "")))];
  return (
    <div class="visual-ties">
      <Show when={props.decision}>
        {(decision) => (
          <button
            type="button"
            class="link link-hover link-primary"
            onClick={() => readDecision(decision().id)}
          >
            {decision().title}
          </button>
        )}
      </Show>
      <Show when={files()[0]}>
        {(first) => (
          <button
            type="button"
            class="link link-hover"
            title={files().join("\n")}
            onClick={() => readCode(first())}
          >
            Code
          </button>
        )}
      </Show>
    </div>
  );
}
