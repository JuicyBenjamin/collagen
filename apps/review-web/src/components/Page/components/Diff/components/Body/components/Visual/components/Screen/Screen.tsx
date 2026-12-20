import { For, Show } from "solid-js";
import type { VisualPart } from "~/data";
import { Moment } from "./components/Moment";

type ScreenData = Extract<VisualPart, { kind: "screen" }>;

/** A screen as a few moments of it, side by side and the same size, each
 *  joined to the next by the action that leads there; under each, its
 *  name. Too narrow for that, they stack, the action between them. */
export function Screen(props: { screen: ScreenData }) {
  // an option's button keeps its column in every moment, so marks line up across them
  const buttons = () => props.screen.moments.some((moment) => moment.shows.some((shown) => shown.kind === "option" && shown.button !== undefined));
  const columns = () => ["minmax(0, 1fr)", ...props.screen.moments.slice(1).map(() => "auto minmax(0, 1fr)")].join(" ");
  return (
    <div class="visual-screen">
      <div class={["visual-moments", { buttons: buttons() }]} style={{ "grid-template-columns": columns() }}>
        <For each={props.screen.moments}>
          {(moment, index) => (
            <>
              <Show when={index() > 0}>
                <div class="visual-action">{moment.after}</div>
              </Show>
              <Moment moment={moment} />
            </>
          )}
        </For>
      </div>
    </div>
  );
}
