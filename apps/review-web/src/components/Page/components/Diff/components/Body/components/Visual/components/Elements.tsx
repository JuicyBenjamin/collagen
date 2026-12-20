import { For, Show } from "solid-js";
import type { VisualPart } from "~/data";

type Box = Extract<VisualPart, { kind: "elements" }>["boxes"][number];

/** A screen as boxes: each element inside the one it sits in, and what
 *  using it does beneath its name. */
export function Elements(props: { boxes: ReadonlyArray<Box> }) {
  const inside = (id: string | undefined) => props.boxes.filter((box) => box.in === id);
  const drawn = (box: Box) => (
    <div class={["visual-box", { acts: box.does !== undefined }]}>
      <span class="visual-box-label">{box.label}</span>
      <Show when={box.does}>{(does) => <span class="visual-box-does">{does()}</span>}</Show>
      <Show when={inside(box.id).length > 0}>
        <div class="visual-boxes">
          <For each={inside(box.id)}>{(child) => drawn(child)}</For>
        </div>
      </Show>
    </div>
  );
  return (
    <div class="visual-boxes">
      <For each={inside(undefined)}>{(box) => drawn(box)}</For>
    </div>
  );
}
