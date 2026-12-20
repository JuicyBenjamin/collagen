import { For, Show } from "solid-js";
import type { VisualBlocks } from "~/data";

/** The key: each shape this Visual draws and what it is, drawn by the same
 *  rules as the pictures, so it looks exactly like what it names. Pinned
 *  atop the blocks while they scroll; a shape none of them draws is left out. */
export function Key(props: { visual: VisualBlocks }) {
  const has = (
    kind:
      | "flows"
      | "interfaces"
      | "unchanged"
      | "dataModels"
      | "permissions"
      | "automations"
      | "removals",
  ) => (props.visual[kind] ?? []).length > 0;
  // a data model's field only one side has: removed, or added
  const onlyIn = (side: "before" | "after") =>
    (props.visual.dataModels ?? []).some((model) =>
      model[side].some(
        (field) =>
          !model[side === "before" ? "after" : "before"].some(
            (other) => other.label === field.label,
          ),
      ),
    );
  const kinds = () => [
    ...(has("flows") || has("unchanged") || has("dataModels")
      ? [{ kind: "element", name: "Element" }]
      : []),
    ...(has("flows") || has("permissions") ? [{ kind: "action", name: "Action" }] : []),
    ...(has("flows") || has("automations") ? [{ kind: "state", name: "Result" }] : []),
    ...(has("automations") ? [{ kind: "event", name: "Trigger" }] : []),
    ...(has("automations") ? [{ kind: "function", name: "Handler" }] : []),
    ...(has("removals") || onlyIn("before") ? [{ kind: "element removed", name: "Removed" }] : []),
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
        <Show when={(props.visual.flows ?? []).some((flow) => (flow.failures ?? []).length > 0)}>
          <li>
            <svg class="visual-key-line" viewBox="0 0 32 8" aria-hidden="true">
              <path class="failure" d="M0 4H30" marker-end="url(#visual-arrow)" />
            </svg>
            Failure
          </li>
        </Show>
      </ul>
    </Show>
  );
}
