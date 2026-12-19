import { Match, Switch } from "solid-js";
import type { SpotDrawn } from "~/data";
import { Flow } from "../../../Flow";
import { Cropped } from "./components/Cropped";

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
        <Match when={props.drawn.at === "frame" ? props.drawn : null}>{(frame) => <Cropped frame={frame().frame} parts={frame().parts} path={props.path} />}</Match>
        <Match when={props.drawn.at === "element" ? props.drawn : null}>
          {(element) => <Cropped frame={element().frame} parts={element().parts} path={props.path} focus={{ kind: "element", ...element().element }} />}
        </Match>
        <Match when={props.drawn.at === "part" ? props.drawn : null}>
          {(part) => (
            <Cropped
              // a part no frame uses is drawn on a page of its own
              frame={part().frame ?? { name: part().part, device: "desktop", theme: "light", html: `<part name="${part().part.replace(/"/g, "&quot;")}"></part>` }}
              parts={part().parts}
              path={props.path}
              focus={{ kind: "part", name: part().part }}
            />
          )}
        </Match>
      </Switch>
    </div>
  );
}
