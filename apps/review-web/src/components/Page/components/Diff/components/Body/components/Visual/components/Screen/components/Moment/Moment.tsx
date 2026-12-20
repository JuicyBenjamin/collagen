import { For } from "solid-js";
import type { VisualShown } from "~/data";
import { Shown } from "./components/Shown";

/** The screen at one moment: what it shows, drawn as itself, and its name
 *  beneath. A picture: nothing in it can be pressed or focused. */
export function Moment(props: { moment: { readonly name: string; readonly shows: ReadonlyArray<VisualShown> } }) {
  return (
    <figure class="visual-moment">
      <div class="card card-border visual-moment-frame" inert>
        <div class="card-body">
          <For each={props.moment.shows}>{(shown) => <Shown shown={shown} />}</For>
        </div>
      </div>
      <figcaption class="visual-moment-name">{props.moment.name}</figcaption>
    </figure>
  );
}
