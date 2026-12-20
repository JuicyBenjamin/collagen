import { Show } from "solid-js";
import type { DecisionDesign } from "~/data";
import { Fold } from "~/components/Fold";
import { Drawing } from "./components/Drawing";

/** The spot on a canvas a decision was about: what the canvas calls it, on
 *  whose canvas when it is not the review's own, how the decision deviates
 *  from it, and on a click, the spot drawn — the part, the element, the
 *  frame or the row, as the canvas draws it. On a ticket the reader may not
 *  see, only that. */
export function Design(props: { design: DecisionDesign }) {
  return (
    <div class="decisions-part design">
      <Show when={props.design.hidden ? null : props.design} fallback={<p class="who">Canvas on a hidden ticket</p>}>
        {(spot) => (
          <Fold>
            <p class="who">
              Canvas
              <Show when={spot().on}>{(on) => ` on ${on().title}`}</Show>
            </p>
            <p class="design-head">
              <Fold.Trigger look="link">{spot().handle}</Fold.Trigger>
              <Show when={spot().drawn.at !== "gone" && spot().moment !== "logged"}>
                <span class="design-moment" title={spot().moment === "changed" ? "Drawn as it is now: the frame changed after this decision" : "Drawn as it is now: how it was then is not recorded"}>
                  {spot().moment === "changed" ? "changed since" : "as it is now"}
                </span>
              </Show>
              <a class="link design-open" href={spot().path}>
                canvas
              </a>
            </p>
            <Show when={spot().deviation}>
              {(deviation) => (
                <p class="design-deviation">
                  <span class="badge badge-sm badge-soft badge-warning">Deviates</span>
                  <span>{deviation()}</span>
                </p>
              )}
            </Show>
            <Fold.Panel>
              <Drawing drawn={spot().drawn} path={spot().path} />
            </Fold.Panel>
          </Fold>
        )}
      </Show>
    </div>
  );
}
