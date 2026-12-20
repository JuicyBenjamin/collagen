import { For, Show } from "solid-js";
import type { VisualCall } from "~/data";

/** A tool or API as its caller meets it: its name, who calls it, what goes
 *  in, what comes back, what is refused. Its edge has double sides, the
 *  shape a call has everywhere on the page. */
export function Call(props: { call: VisualCall }) {
  return (
    <div class="card visual-call">
      <div class="card-body">
        <p class="visual-call-head">
          <Show when={props.call.name.label}>
            {(label) => <span class="visual-call-name visual-label">“{label()}”</span>}
          </Show>
          <span>called by {props.call.by}</span>
        </p>
        <dl class="visual-call-terms">
          <Show when={props.call.takes.length > 0}>
            <dt>Takes</dt>
            <dd>
              <ul>
                <For each={props.call.takes}>
                  {(take) => (
                    <li>
                      <code>{take.name}</code> {take.what}
                    </li>
                  )}
                </For>
              </ul>
            </dd>
          </Show>
          <dt>Gives</dt>
          <dd>{props.call.gives}</dd>
          <Show when={props.call.refuses.length > 0}>
            <dt>Refuses</dt>
            <dd>
              <ul>
                <For each={props.call.refuses}>{(refusal) => <li>{refusal}</li>}</For>
              </ul>
            </dd>
          </Show>
        </dl>
      </div>
    </div>
  );
}
