import { For, Show } from "solid-js";
import type { VisualCall, VisualCallItem } from "~/data";

const KIND = { tool: "Tool for AIs", endpoint: "API endpoint", command: "Command" } as const;

/** A tool, endpoint or command as its caller meets it: what kind it is, its
 *  name in the code (its part's title says it in words), who uses it for
 *  what, then its input, output and errors, a list down, each marked as a record's fields are: added, removed, or
 *  dimmed where it stays as it was. */
export function Call(props: { call: VisualCall }) {
  const output = (): ReadonlyArray<VisualCallItem> =>
    typeof props.call.output === "string" ? [{ what: props.call.output }] : props.call.output;
  const errors = (): ReadonlyArray<VisualCallItem> =>
    props.call.errors.map((error) => (typeof error === "string" ? { what: error } : error));
  const marked = (item: { readonly change?: string }) => ({
    new: props.call.added === true || item.change === "added",
    removed: item.change === "removed",
    "visual-call-same": props.call.added !== true && item.change === "unchanged",
  });
  const terms = () => [
    { name: "Input", items: props.call.input },
    { name: "Output", items: output() },
    { name: "Errors", items: errors() },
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
