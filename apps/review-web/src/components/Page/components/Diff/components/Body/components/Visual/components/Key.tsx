import { For, Show } from "solid-js";
import type { Visual } from "~/data";

/** The key: each shape this Visual uses and what it is, drawn by the same
 *  rules as the pictures, so it looks exactly like what it names. */
export function Key(props: { visual: Visual }) {
  const has = (kind: "uses" | "calls" | "same" | "shapes" | "rules" | "runs" | "gone") => (props.visual[kind] ?? []).length > 0;
  const kinds = () => [
    ...(has("uses") || has("same") || has("gone") ? [{ kind: "element", name: "You see" }] : []),
    ...(has("uses") || has("rules") ? [{ kind: "action", name: "You do" }] : []),
    ...(has("uses") || has("runs") ? [{ kind: "state", name: "You get" }] : []),
    ...(has("runs") ? [{ kind: "event", name: "When" }] : []),
    ...(has("calls") || has("runs") ? [{ kind: "function", name: "Code that runs" }] : []),
    ...(has("gone") || has("shapes") ? [{ kind: "element removed", name: "Gone" }] : []),
    ...(has("shapes") ? [{ kind: "element new", name: "New" }] : []),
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
            Goes wrong
          </li>
        </Show>
      </ul>
    </Show>
  );
}
