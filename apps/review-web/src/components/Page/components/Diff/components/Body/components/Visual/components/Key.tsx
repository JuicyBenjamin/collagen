import { For, Show } from "solid-js";
import type { VisualBlocks } from "~/data";

/** The key: each shape this Visual uses and what it is, drawn by the same
 *  rules as the pictures, so it looks exactly like what it names. */
export function Key(props: { visual: VisualBlocks }) {
  const has = (kind: "uses" | "calls" | "same" | "shapes" | "rules" | "runs" | "gone") =>
    (props.visual[kind] ?? []).length > 0;
  const kinds = () => [
    ...(has("uses") || has("same") || has("gone") ? [{ kind: "element", name: "Element" }] : []),
    ...(has("uses") || has("rules") ? [{ kind: "action", name: "Action" }] : []),
    ...(has("uses") || has("runs") ? [{ kind: "state", name: "Result" }] : []),
    ...(has("runs") ? [{ kind: "event", name: "Trigger" }] : []),
    ...(has("calls") || has("runs") ? [{ kind: "function", name: "Code" }] : []),
    ...(has("gone") || has("shapes") ? [{ kind: "element removed", name: "Removed" }] : []),
    ...(has("shapes") ? [{ kind: "element new", name: "Added" }] : []),
  ];
  return (
    <Show when={kinds().length > 0}>
      <ul class="visual-key" aria-label="Key">
        <For each={kinds()}>
          {(each) => (
            <li>
              <span class={`visual-node visual-glyph ${each.kind}`} />
              {each.name}
            </li>
          )}
        </For>
        <Show when={(props.visual.uses ?? []).some((use) => (use.fails ?? []).length > 0)}>
          <li>
            <svg class="visual-key-line" viewBox="0 0 32 8" aria-hidden="true">
              <path class="fails" d="M0 4H30" marker-end="url(#visual-arrow)" />
            </svg>
            Failure
          </li>
        </Show>
      </ul>
    </Show>
  );
}
