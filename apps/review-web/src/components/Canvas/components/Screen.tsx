import { createSignal, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { DEVICES, SCREEN_HEAD, versionOf, type Box, type DesignPart, type Screen as ScreenData, type ScreenMeasure } from "~/canvasData";
import { labelOf, measurePage, nameOf, pageOf } from "../page";

// One screen of a proposal's flow: its name above, the device around it,
// and the page filling the device's viewport, in a frame of its own. A page
// longer than its device runs on below the fold, which is marked.
//
// Once drawn it is measured: every element's box, and what came out wrong
// (squeezed, sticking out, clipped, cut off), written to the canvas for the
// AI that drew it to read back. A page measures a screen only when no
// measure of this version of it is there yet. Hovering an element outlines
// it with how it is written and its size; the frame takes no pointer, so
// nothing in it is pressed and the canvas still pans.
//
// A screen being drawn in passes shows how far it has come: an outline is
// its empty device, shimmering; a rough one is drawn blurred, and comes into
// focus when it is drawn in detail.

interface Hovered {
  readonly box: Box;
  readonly name: string;
}

export function Screen(props: {
  readonly screen: ScreenData;
  readonly parts: ReadonlyArray<DesignPart>;
  readonly box: Box;
  readonly zoom: number;
  readonly measured: ScreenMeasure | undefined;
  readonly onMeasure: (measure: ScreenMeasure) => void;
  /** The frame the page is drawn in, for what is under a sticker put on it. */
  readonly onFrame: (frame: HTMLIFrameElement) => void;
}): JSX.Element {
  let view: HTMLDivElement | undefined;
  let frame: HTMLIFrameElement | undefined;
  const fold = () => DEVICES[props.screen.device].height;
  const [hovered, setHovered] = createSignal<Hovered | null>(null);
  const page = () => pageOf(props.screen, props.parts);
  const version = () => versionOf(props.screen, props.parts);

  const measure = () => {
    const document = frame?.contentDocument;
    if (!document?.body || props.measured?.version === version()) return;
    props.onMeasure(measurePage(document, version(), props.box.height));
  };
  // every change to the screen or the parts is a new page, measured once it has loaded
  const loaded = () => {
    // after fonts, so text is measured as it shows
    void frame?.contentDocument?.fonts.ready.then(() => requestAnimationFrame(measure));
  };
  const hover = (event: PointerEvent) => {
    const document = frame?.contentDocument;
    if (!view || !document) return;
    const rect = view.getBoundingClientRect();
    const scale = rect.width / props.box.width;
    const element = document.elementFromPoint((event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale);
    if (!element || element === document.body || element === document.documentElement) return setHovered(null);
    const box = element.getBoundingClientRect();
    const label = labelOf(element);
    setHovered({ box: { x: box.left, y: box.top, width: box.width, height: box.height }, name: `${nameOf(element)}${label ? ` "${label}"` : ""}` });
  };

  return (
    <section class="canvas-screen" data-device={props.screen.device} data-stage={props.screen.stage} aria-label={props.screen.name} style={{ transform: `translate(${props.box.x}px, ${props.box.y - SCREEN_HEAD}px)`, width: `${props.box.width}px` }}>
      <h3 class="canvas-screen-name">{props.screen.name}</h3>
      {/* a picture of a screen: its controls are drawn, not used, so no agent is offered them */}
      <div ref={view} class="canvas-screen-view" data-agent-hidden data-theme={props.screen.theme} style={{ height: `${props.box.height}px` }} onPointerMove={hover} onPointerLeave={() => setHovered(null)}>
        <Show when={props.screen.stage !== "outline"} fallback={<div class="canvas-screen-outline" />}>
          <iframe
            ref={(element) => {
              frame = element;
              props.onFrame(element);
            }}
            class="canvas-screen-page" title={props.screen.name} sandbox="allow-same-origin" srcdoc={page()} tabindex={-1} onLoad={loaded} />
        </Show>
        <Show when={props.box.height > fold()}>
          <div class="canvas-screen-fold" style={{ top: `${fold()}px` }}>
            <span>fold</span>
          </div>
        </Show>
      </div>
      {/* outside the viewport, which clips: its tag may reach past the screen's edge */}
      <Show when={hovered()}>
        {(element) => (
          <div class="canvas-screen-hover" style={{ transform: `translate(${element().box.x}px, ${element().box.y + SCREEN_HEAD}px)`, width: `${element().box.width}px`, height: `${element().box.height}px`, "--zoom": String(props.zoom) }}>
            <span class="canvas-screen-hover-tag">
              {element().name} · {Math.round(element().box.width)}×{Math.round(element().box.height)}
            </span>
          </div>
        )}
      </Show>
    </section>
  );
}
