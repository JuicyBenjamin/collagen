import { For, Show } from "solid-js";
import type { Visual, VisualKind } from "~/data";

const NAMES: Record<VisualKind, string> = { element: "Element", action: "Action", state: "State", function: "Function", branch: "Branch" };

/** The key to the notation: only what this Visual uses, each glyph drawn
 *  by the same rules as the pictures, so it looks exactly like what it
 *  names. */
export function Key(props: { visual: Visual }) {
  const nodes = () => props.visual.parts.flatMap((part) => part.nodes);
  const links = () => props.visual.parts.flatMap((part) => part.links);
  const kinds = () => (Object.keys(NAMES) as Array<VisualKind>).filter((kind) => nodes().some((node) => node.kind === kind));
  const changes = () => (["new", "changed", "removed"] as const).filter((change) => nodes().some((node) => node.change === change));
  const ends = () => links().some((link) => link.from === "start" || link.to === "end");
  return (
    <ul class="visual-key" aria-label="Key">
      <For each={kinds()}>
        {(kind) => (
          <li>
            <span class={["visual-node", "visual-glyph", kind]}>
              <Show when={kind === "branch"}>
                <svg class="visual-diamond" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <polygon points="0,50 50,0 100,50 50,100" vector-effect="non-scaling-stroke" />
                </svg>
              </Show>
            </span>
            {NAMES[kind]}
          </li>
        )}
      </For>
      <Show when={ends()}>
        <li>
          <span class="visual-end start" />
          <span class="visual-end end" />
          Start, end
        </li>
      </Show>
      <Show when={links().length > 0}>
        <li>
          <svg class="visual-key-line" viewBox="0 0 32 8" aria-hidden="true">
            <path d="M0 4H30" marker-end="url(#visual-arrow)" />
          </svg>
          Leads to
        </li>
      </Show>
      <Show when={links().some((link) => link.fails)}>
        <li>
          <svg class="visual-key-line" viewBox="0 0 32 8" aria-hidden="true">
            <path class="fails" d="M0 4H30" marker-end="url(#visual-arrow)" />
          </svg>
          Fails
        </li>
      </Show>
      <For each={changes()}>
        {(change) => (
          <li>
            <span class={["visual-node", "visual-glyph", "element", change]} />
            {change === "new" ? "New" : change === "changed" ? "Changed" : "Removed"}
          </li>
        )}
      </For>
    </ul>
  );
}
