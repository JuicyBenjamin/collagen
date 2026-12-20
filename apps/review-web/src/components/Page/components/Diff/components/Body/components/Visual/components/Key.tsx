import { For, Show } from "solid-js";
import type { Visual } from "~/data";

/** The key: each slot's shape, drawn by the same rules as the pictures, so
 *  it looks exactly like what it names; only what this Visual uses. */
export function Key(props: { visual: Visual }) {
  const uses = () => props.visual.uses ?? [];
  const kinds = () => [
    ...(uses().length > 0
      ? [
          { kind: "element", name: "You see" },
          { kind: "action", name: "You do" },
          { kind: "state", name: "You get" },
        ]
      : []),
    ...((props.visual.calls ?? []).length > 0 ? [{ kind: "function", name: "Called" }] : []),
  ];
  return (
    <ul class="visual-key" aria-label="Key">
      <For each={kinds()}>
        {(each) => (
          <li>
            <span class={["visual-node", "visual-glyph", each.kind]} />
            {each.name}
          </li>
        )}
      </For>
      <Show when={uses().some((use) => (use.fails ?? []).length > 0)}>
        <li>
          <svg class="visual-key-line" viewBox="0 0 32 8" aria-hidden="true">
            <path class="fails" d="M0 4H30" marker-end="url(#visual-arrow)" />
          </svg>
          Goes wrong
        </li>
      </Show>
    </ul>
  );
}
