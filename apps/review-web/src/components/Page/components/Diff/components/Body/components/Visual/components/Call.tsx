import { For, Show } from "solid-js";
import type { VisualCall, VisualCallItem } from "~/data";

const KIND = { tool: "Tool for AIs", endpoint: "API endpoint", command: "Command" } as const;

/** A tool, endpoint or command as its caller meets it: what kind it is, its
 *  name in the code (its part's title says it in words), who uses it for what, then what it takes, gives and refuses, a
 *  list down, each marked as a record's fields are: added, removed, or
 *  dimmed where it stays as it was. */
export function Call(props: { call: VisualCall }) {
  const gives = (): ReadonlyArray<VisualCallItem> =>
    typeof props.call.gives === "string" ? [{ what: props.call.gives }] : props.call.gives;
  const refuses = (): ReadonlyArray<VisualCallItem> =>
    props.call.refuses.map((refusal) =>
      typeof refusal === "string" ? { what: refusal } : refusal,
    );
  const marked = (item: { readonly change?: string }) => ({
    new: props.call.added === true || item.change === "added",
    removed: item.change === "removed",
    "visual-call-same": props.call.added !== true && item.change === "unchanged",
  });
  const terms = () => [
    { name: "Takes", items: props.call.takes },
    { name: "Gives", items: gives() },
    { name: "Refuses", items: refuses() },
  ];
  return (
    <div class="visual-call">
      <p class="visual-call-head">
        <Show when={props.call.kind}>
          {(kind) => <span class="visual-call-kind">{KIND[kind()]}</span>}
        </Show>
        <Show when={props.call.added}>
          <span class="visual-call-new">New</span>
        </Show>
      </p>
      <Show when={props.call.name.label}>
        {(label) => <p class="visual-call-name">“{label()}”</p>}
      </Show>
      <Show when={props.call.says ?? (props.call.by ? `Called by ${props.call.by}.` : undefined)}>
        {(says) => <p class="visual-call-says">{says()}</p>}
      </Show>
      <dl class="visual-call-terms">
        <For each={terms().filter((term) => term.items.length > 0)}>
          {(term) => (
            <>
              <dt>{term.name}</dt>
              <dd>
                <ul>
                  <For each={term.items}>{(item) => <li class={marked(item)}>{item.what}</li>}</For>
                </ul>
              </dd>
            </>
          )}
        </For>
      </dl>
    </div>
  );
}
