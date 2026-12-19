import { For } from "solid-js";
import { DEVICES } from "~/canvasData";
import { pageOf } from "~/canvasPage";
import type { RowDrawn } from "~/data";
import { spacePx } from "~/lengths";

/** How tall each frame is drawn, in steps of --spacing. */
const SHOWN_STEPS = 48;

/** A row's frames left to right, drawn as the canvas draws
 *  them, down to one height: each above its fold, and the canvas at the
 *  row a click away. */
export function Flow(props: { row: RowDrawn; path: string }) {
  const shown = spacePx(SHOWN_STEPS);
  return (
    <ol class="chosen-flow">
      <For each={props.row.frames}>
        {(frame) => {
          const device = DEVICES[frame.device];
          return (
            <li>
              <a class="chosen-frame" href={props.path}>
                <span class="chosen-frame-view">
                  <iframe
                    title={frame.name}
                    sandbox=""
                    tabindex={-1}
                    srcdoc={pageOf(frame, props.row.parts)}
                    // the device's viewport in canvas units, zoomed down to the height shown
                    style={{
                      width: `${device.width}px`,
                      height: `${device.height}px`,
                      zoom: String(shown / device.height),
                    }}
                  />
                </span>
                <span>{frame.name}</span>
              </a>
            </li>
          );
        }}
      </For>
    </ol>
  );
}
