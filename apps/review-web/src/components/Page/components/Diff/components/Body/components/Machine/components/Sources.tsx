import { For } from "solid-js";
import { TOP } from "../stage";
import { space } from "~/lengths";

/** Where what moves things comes from, stacked down the left, the one
 *  giving now lit. */
export function Sources(props: {
  sources: ReadonlyArray<{ readonly id: string; readonly name: string; readonly gives: string }>;
  giving?: string;
  width: number;
}) {
  return (
    <div class="machine-sources" style={{ "margin-top": `${space((TOP) / 4)}`, width: `${space((props.width) / 4)}` }}>
      <For each={props.sources}>
        {(source) => (
          <div class={{ "machine-source": true, lit: props.giving === source.id }}>
            <span class="machine-source-name">{source.name}</span>
            <span class="machine-source-gives">gives {source.gives}</span>
          </div>
        )}
      </For>
    </div>
  );
}
