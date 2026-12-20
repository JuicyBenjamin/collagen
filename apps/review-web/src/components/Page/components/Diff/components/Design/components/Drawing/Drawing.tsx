import { Match, Switch } from "solid-js";
import type { SpotDrawn } from "~/data";
import { Flow } from "../../../Flow";
import { Cropped } from "./components/Cropped";
import { cutOf } from "./cut";

/** A spot drawn at its depth: a row's frames side by side, a frame above its
 *  fold, an element or a part cut out of the frame it is on with a little
 *  of what is around it — or that it is gone from the canvas. Never blank. */
export function Drawing(props: { drawn: SpotDrawn; path: string }) {
  return (
    <div class="design-drawn">
      <Switch>
        <Match when={props.drawn.at === "gone" ? props.drawn : null}>{(gone) => <p class="stale">{gone().what === "row" ? "Its row is gone from the canvas." : "Its part is gone from the canvas."}</p>}</Match>
        <Match when={props.drawn.at === "row" ? props.drawn : null}>
          {(row) => (
            <>
              {row().fellBack ? <p class="stale">Its frame is gone; its row as it is now.</p> : null}
              <Flow row={row()} path={props.path} />
            </>
          )}
        </Match>
        <Match when={cutOf(props.drawn)}>{(cut) => <Cropped frame={cut().frame} parts={cut().parts} path={props.path} focus={cut().focus} />}</Match>
      </Switch>
    </div>
  );
}
