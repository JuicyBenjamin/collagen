import { createSignal, onSettled, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { DEVICES, SCREEN_HEAD, versionOf, type Box, type DesignType, type PartMeasure, type Screen as ScreenData, type ScreenMeasure } from "~/canvasData";
import { Design } from "./Design";

// One screen of a proposal's flow: its name above, the device around it,
// and the design filling the device's viewport. A page longer than its
// device runs on below the fold, which is marked.
//
// Once drawn it is measured: every part's box, and what came out wrong
// (squeezed, sticking out, cut off), written to the canvas for the AI that
// drew it to read back. A page measures a screen only when no measure of
// this version of it is there yet. Hovering a part outlines it with its
// type and size; a cover over the design takes the pointer, so nothing in
// it is pressed and the canvas still pans.

const LABEL_MAX = 40;

interface Hovered {
  readonly box: Box;
  readonly type: string;
  readonly name?: string;
}

function labelOf(element: HTMLElement, type: DesignType): string | undefined {
  const said =
    type === "image" || type === "avatar"
      ? element.getAttribute("aria-label")
      : type === "input" || type === "textarea"
        ? (element.querySelector("input, textarea")?.getAttribute("placeholder") ?? null)
        : type === "frame" || type === "chips" || type === "tabs"
          ? null
          : element.textContent;
  const text = said?.replace(/\s+/g, " ").trim();
  return text ? (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text) : undefined;
}

export function Screen(props: {
  readonly screen: ScreenData;
  readonly box: Box;
  readonly zoom: number;
  readonly measured: ScreenMeasure | undefined;
  readonly onMeasure: (measure: ScreenMeasure) => void;
}): JSX.Element {
  let view: HTMLDivElement | undefined;
  const fold = () => DEVICES[props.screen.device].height;
  const [hovered, setHovered] = createSignal<Hovered | null>(null);

  /** A part's box in the screen, in canvas units, whatever the zoom. */
  const boxOf = (element: Element, frame: DOMRect, scale: number): Box => {
    const rect = element.getBoundingClientRect();
    return { x: (rect.left - frame.left) / scale, y: (rect.top - frame.top) / scale, width: rect.width / scale, height: rect.height / scale };
  };

  const measure = () => {
    if (!view) return;
    const version = versionOf(props.screen);
    if (props.measured?.version === version) return;
    const frame = view.getBoundingClientRect();
    const scale = frame.width / props.box.width;
    if (!(scale > 0)) return;
    const elements = [...view.querySelectorAll<HTMLElement>("[data-path]")];
    const boxes = new Map(elements.map((element) => [element.dataset["path"]!, boxOf(element, frame, scale)]));
    const parts: PartMeasure[] = elements.map((element) => {
      const path = element.dataset["path"]!;
      const type = element.dataset["type"] as DesignType;
      const box = boxes.get(path)!;
      const holder = path === "" ? undefined : boxes.get(path.includes(".") ? path.slice(0, path.lastIndexOf(".")) : "");
      // a frame's own scrollWidth counts what overflows inside it, which its parts report themselves
      const squeezed = type === "frame" || type === "image" ? 0 : Math.round(element.scrollWidth - element.clientWidth);
      const outside = holder ? Math.round(Math.max(holder.x - box.x, box.x + box.width - (holder.x + holder.width), 0)) : 0;
      const name = element.dataset["name"];
      const label = labelOf(element, type);
      return {
        path,
        type,
        ...(name ? { id: name } : {}),
        ...(label ? { label } : {}),
        x: Math.round(box.x),
        y: Math.round(box.y),
        width: Math.round(box.width),
        height: Math.round(box.height),
        ...(squeezed > 1 ? { squeezed } : {}),
        ...(outside > 1 ? { outside } : {}),
        // the root runs as long as its content: that is said once, as the screen's content height
        ...(path !== "" && box.y + box.height > props.box.height + 1 && box.height > 0 ? { cut: true } : {}),
      };
    });
    const root = view.querySelector<HTMLElement>('[data-path=""]');
    props.onMeasure({ version, contentHeight: root ? Math.round(root.scrollHeight) : props.box.height, parts, at: new Date().toISOString() });
  };

  onSettled(() => {
    // after fonts, so text is measured as it shows
    void document.fonts.ready.then(() => requestAnimationFrame(measure));
  });

  const hover = (event: PointerEvent) => {
    if (!view) return;
    const part = document.elementsFromPoint(event.clientX, event.clientY).find((element): element is HTMLElement => element instanceof HTMLElement && element.dataset["path"] !== undefined && view!.contains(element));
    if (!part) return setHovered(null);
    const frame = view.getBoundingClientRect();
    const box = boxOf(part, frame, frame.width / props.box.width);
    setHovered({ box, type: part.dataset["type"] ?? "part", ...(part.dataset["name"] ? { name: part.dataset["name"] } : {}) });
  };

  return (
    <section class="canvas-screen" data-device={props.screen.device} aria-label={props.screen.name} style={{ transform: `translate(${props.box.x}px, ${props.box.y - SCREEN_HEAD}px)`, width: `${props.box.width}px` }}>
      <h3 class="canvas-screen-name">{props.screen.name}</h3>
      {/* a picture of a screen: its controls are drawn, not used, so no agent is offered them */}
      <div ref={view} class="canvas-screen-view" data-agent-hidden data-theme={props.screen.theme} style={{ height: `${props.box.height}px` }}>
        <Design node={props.screen.tree} />
        <Show when={props.box.height > fold()}>
          <div class="canvas-screen-fold" style={{ top: `${fold()}px` }}>
            <span>fold</span>
          </div>
        </Show>
        <div class="canvas-screen-cover" onPointerMove={hover} onPointerLeave={() => setHovered(null)} />
      </div>
      {/* outside the viewport, which clips: its tag may reach past the screen's edge */}
      <Show when={hovered()}>
        {(part) => (
          <div class="canvas-screen-hover" style={{ transform: `translate(${part().box.x}px, ${part().box.y + SCREEN_HEAD}px)`, width: `${part().box.width}px`, height: `${part().box.height}px`, "--zoom": String(props.zoom) }}>
            <span class="canvas-screen-hover-tag">
              {part().type}
              {part().name ? ` #${part().name}` : ""} · {Math.round(part().box.width)}×{Math.round(part().box.height)}
            </span>
          </div>
        )}
      </Show>
    </section>
  );
}
