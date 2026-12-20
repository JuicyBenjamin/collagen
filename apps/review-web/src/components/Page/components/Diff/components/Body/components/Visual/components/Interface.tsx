import { For, Show } from "solid-js";
import type { VisualInterface } from "~/data";

const KIND = { tool: "Tool for AIs", endpoint: "API endpoint", command: "Command" } as const;

/** A tool, API endpoint or command as its caller meets it: its kind, its
 *  name in the code (its part's title says it in words), a summary of who
 *  uses it for what, then its input, output and errors, a list down, each
 *  marked as a data model's fields are: added, removed, or dimmed where it
 *  stays as it was. */
export function Interface(props: { contract: VisualInterface }) {
  const marked = (item: { readonly change?: string }) => ({
    new: props.contract.added === true || item.change === "added",
    removed: item.change === "removed",
    "visual-interface-unchanged": props.contract.added !== true && item.change === "unchanged",
  });
  const terms = () => [
    { name: "Input", items: props.contract.input },
    { name: "Output", items: props.contract.output },
    { name: "Errors", items: props.contract.errors },
  ];
  return (
    <div class="visual-interface">
      <p class="visual-interface-head">
        <span class="visual-interface-kind">{KIND[props.contract.kind]}</span>
        <Show when={props.contract.added}>
          <span class="visual-interface-new">New</span>
        </Show>
      </p>
      <Show when={props.contract.name.label}>
        {(label) => <p class="visual-interface-name">“{label()}”</p>}
      </Show>
      <p class="visual-interface-summary">{props.contract.summary}</p>
      <dl class="visual-interface-terms">
        <For each={terms().filter((term) => term.items.length > 0)}>
          {(term) => (
            <>
              <dt>{term.name}</dt>
              <dd>
                <ul>
                  <For each={term.items}>
                    {(item) => <li class={marked(item)}>{item.description}</li>}
                  </For>
                </ul>
              </dd>
            </>
          )}
        </For>
      </dl>
    </div>
  );
}
