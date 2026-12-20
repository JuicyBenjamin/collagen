import { Show } from "solid-js";
import { Toggle } from "@ui-sdk/solid/toggle";
import type { PictureBox } from "~/picture";
import { Thumbnail } from "./components/Thumbnail";

/** A decision or fork as one box of the diagram: its canvas
 *  spot on top where it has one, its title as the toggle that picks it, and
 *  what was done; on a box touching most others, how many, and on those it
 *  touches while it is picked, a lit edge. A click anywhere on it picks it. */
export function Box(props: { box: PictureBox; chosen: boolean; touched: boolean; touches?: number; onPick: () => void }) {
  return (
    <div class={["card card-border card-sm diagram-box", { chosen: props.chosen, touched: props.touched }]} data-slot={props.box.id} onClick={() => props.onPick()}>
      <Show when={props.box.spot}>{(spot) => <Thumbnail drawn={spot().drawn} onPick={props.onPick} />}</Show>
      <div class="card-body">
        <Toggle value={props.box.id} title={props.box.title} class={["btn btn-sm", props.chosen ? "btn-soft btn-primary" : "btn-ghost", "diagram-box-name"]}>
          <span>{props.box.title}</span>
        </Toggle>
        <p class="diagram-box-what">{props.box.what}</p>
        <Show when={props.touches}>{(count) => <p class="diagram-box-touches">touches {count()} cards</p>}</Show>
      </div>
    </div>
  );
}
