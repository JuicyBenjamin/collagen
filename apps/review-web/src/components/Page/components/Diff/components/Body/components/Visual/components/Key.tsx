import { For, Show } from "solid-js";
import type { VisualBlocks } from "~/data";

/** The key: each shape this Visual draws and what it is, drawn by the same
 *  rules as the pictures, so it looks exactly like what it names. Pinned
 *  atop the blocks while they scroll; a shape none of them draws is left out. */
export function Key(props: { visual: VisualBlocks }) {
  const has = (kind: "uses" | "calls" | "same" | "shapes" | "rules" | "runs" | "gone") =>
    (props.visual[kind] ?? []).length > 0;
  // a record's field only one side has: taken out, or added
  const onlyIn = (side: "before" | "after") =>
    (props.visual.shapes ?? []).some((shape) =>
      shape[side].some(
        (field) =>
          !shape[side === "before" ? "after" : "before"].some(
            (other) => other.label === field.label,
          ),
      ),
    );
  const kinds = () => [
    ...(has("uses") || has("same") || has("shapes") ? [{ kind: "element", name: "Element" }] : []),
    ...(has("uses") || has("rules") ? [{ kind: "action", name: "Action" }] : []),
    ...(has("uses") || has("runs") ? [{ kind: "state", name: "Result" }] : []),
    ...(has("runs") ? [{ kind: "event", name: "Trigger" }] : []),
    ...(has("runs") ? [{ kind: "function", name: "Code" }] : []),
    ...(has("gone") || onlyIn("before") ? [{ kind: "element removed", name: "Removed" }] : []),
    ...(onlyIn("after") ? [{ kind: "element new", name: "Added" }] : []),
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
