import { For } from "solid-js";
import { DEVICES } from "~/canvasData";
import { pageOf } from "~/canvasPage";
import type { DesignDrawn } from "~/data";
import { spacePx } from "~/lengths";

/** How tall each screen is drawn, in steps of --spacing. */
const SHOWN_STEPS = 48;

/** A proposed design's screens left to right, drawn as the canvas draws
 *  them, down to one height: each above its fold, and the canvas at the
 *  design a click away. */
export function Flow(props: { design: DesignDrawn; path: string }) {
  const shown = spacePx(SHOWN_STEPS);
  return (
    <ol class="design-flow">
      <For each={props.design.screens}>
        {(screen) => {
          const device = DEVICES[screen.device];
          return (
            <li>
              <a class="design-screen" href={props.path}>
                <span class="design-screen-view">
                  <iframe
                    title={screen.name}
                    sandbox=""
                    tabindex={-1}
                    srcdoc={pageOf(screen, props.design.parts)}
                    // the device's viewport in canvas units, zoomed down to the height shown
                    style={{
                      width: `${device.width}px`,
                      height: `${device.height}px`,
                      zoom: String(shown / device.height),
                    }}
                  />
                </span>
                <span>{screen.name}</span>
              </a>
            </li>
          );
        }}
      </For>
    </ol>
  );
}
