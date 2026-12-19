import { Show } from "solid-js";
import { Toggle } from "@ui-sdk/solid/toggle";
import type { PictureBox } from "~/picture";
import { Thumbnail } from "./components/Thumbnail";

/** A decision or fork in the road as one box of the diagram, every box the
 *  same size: its canvas spot drawn small on top — a blank strip where it
 *  has none and others do, so the columns line up — what it is called, as
 *  the toggle that picks it, what was done, and how many files. A click
 *  anywhere on it picks it. */
export function Box(props: { box: PictureBox; spotted: boolean; chosen: boolean; onPick: () => void }) {
  return (
    <div class={["card card-border card-sm diagram-box", { chosen: props.chosen }]} data-slot={props.box.id} onClick={() => props.onPick()}>
      <Show when={props.spotted}>
        <Show when={props.box.spot} fallback={<div class="picture-thumb diagram-blank" aria-hidden="true" />}>
          {(spot) => <Thumbnail drawn={spot().drawn} onPick={props.onPick} />}
        </Show>
      </Show>
      <div class="card-body">
        <Toggle value={props.box.id} title={props.box.title} class={["btn btn-sm", props.chosen ? "btn-soft btn-primary" : "btn-ghost", "diagram-box-name"]}>
          <span>{props.box.title}</span>
        </Toggle>
        <p class="diagram-box-what">{props.box.what}</p>
        <p class="diagram-box-files">{props.box.code.length === 1 ? "1 file" : `${props.box.code.length} files`}</p>
      </div>
    </div>
  );
}
