import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { DEVICES, SCREEN_HEAD, type Box, type Screen as ScreenData } from "~/canvasData";
import { Design } from "./Design";

// One screen of a proposal's flow: its name above, the device around it,
// and the design filling the device's viewport. A page longer than its
// device runs on below the fold, which is marked.

export function Screen(props: { readonly screen: ScreenData; readonly box: Box }): JSX.Element {
  const fold = () => DEVICES[props.screen.device].height;
  return (
    <section class="canvas-screen" data-device={props.screen.device} aria-label={props.screen.name} style={{ transform: `translate(${props.box.x}px, ${props.box.y - SCREEN_HEAD}px)`, width: `${props.box.width}px` }}>
      <h3 class="canvas-screen-name">{props.screen.name}</h3>
      <div class="canvas-screen-view" data-theme={props.screen.theme} style={{ height: `${props.box.height}px` }}>
        <Design node={props.screen.tree} />
        <Show when={props.box.height > fold()}>
          <div class="canvas-screen-fold" style={{ top: `${fold()}px` }}>
            <span>fold</span>
          </div>
        </Show>
      </div>
    </section>
  );
}
