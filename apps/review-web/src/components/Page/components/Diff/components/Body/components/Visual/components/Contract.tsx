import { For, Show } from "solid-js";
import type { VisualPart } from "~/data";

/** An API or tool as a caller meets it: its name, what goes in, what comes
 *  back, and what is refused. */
export function Contract(props: { contract: Extract<VisualPart, { kind: "contract" }> }) {
  return (
    <div class="card visual-contract">
      <div class="card-body">
        <code class="visual-contract-name">{props.contract.name}</code>
        <dl class="visual-contract-terms">
          <Show when={props.contract.takes.length > 0}>
            <dt>Takes</dt>
            <dd>
              <ul>
                <For each={props.contract.takes}>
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
          <dd>{props.contract.gives}</dd>
          <Show when={props.contract.refuses.length > 0}>
            <dt>Refuses</dt>
            <dd>
              <ul>
                <For each={props.contract.refuses}>{(refusal) => <li>{refusal}</li>}</For>
              </ul>
            </dd>
          </Show>
        </dl>
      </div>
    </div>
  );
}
