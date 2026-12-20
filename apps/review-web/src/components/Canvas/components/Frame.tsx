import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { DEVICES, FRAME_HEAD, versionOf, type Box, type CanvasPart, type Frame as FrameData, type FrameMeasure, type FrameStage } from "~/canvasData";
import { labelOf, measurePage, nameOf, pageOf } from "~/canvasPage";

// One frame of a row's flow: its name above, the device around it,
// and the page filling the device's viewport, in a iframe of its own. A page
// longer than its device runs on below the fold, which is marked.
//
// Once drawn it is measured: every element's box, and what came out wrong
// (squeezed, sticking out, clipped, cut off), written to the canvas for the
// AI that drew it to read back. A page measures a frame only when no
// measure of this version of it is there yet. Hovering an element outlines
// it with how it is written and its size; the iframe takes no pointer, so
// nothing in it is pressed and the canvas still pans. While the person
// plays, the page showing takes the pointer and the keys: its buttons press,
// its fields take text, it scrolls, and nothing in it leaves the page.
//
// What a frame took from someone else's row (data-from="K1") is
// outlined in that person's colour and tagged with where it came from.
//
// A frame being drawn in passes shows how far it has come: an outline is
// its empty device, shimmering; a rough one is drawn blurred, and comes into
// focus when it is drawn in detail. Each new pass is drawn in a second iframe
// behind the one showing and fades in over it once loaded, so a redraw never
// blanks the frame.

/** What one of the frame's two iframes holds. */
interface Held {
  readonly version: string;
  readonly stage: FrameStage | undefined;
}

/** How long a new pass takes to fade in over the last. */
const FADE_MS = 450;

interface Hovered {
  readonly box: Box;
  readonly name: string;
}

/** A row something was taken from: its label, its maker and their colour. */
export interface Source {
  readonly label: string;
  readonly name: string;
  readonly color: string;
}

interface Taken {
  readonly box: Box;
  readonly source: Source;
}

export function Frame(props: {
  /** whose column it stands in: what focus mode hides or brings back */
  readonly who?: string;
  readonly frame: FrameData;
  readonly parts: ReadonlyArray<CanvasPart>;
  readonly box: Box;
  readonly zoom: number;
  readonly measured: FrameMeasure | undefined;
  readonly onMeasure: (measure: FrameMeasure) => void;
  /** The iframe the page is drawn in, for what is under a sticker put on it. */
  readonly onIframe: (iframe: HTMLIFrameElement) => void;
  /** Whether the person is using the frames rather than moving around them. */
  readonly playing: boolean;
  /** The row a data-from names; none for one not on the canvas. */
  readonly sourceOf: (label: string) => Source | undefined;
}): JSX.Element {
  let view: HTMLDivElement | undefined;
  const iframes: HTMLIFrameElement[] = [];
  const fold = () => DEVICES[props.frame.device].height;
  const [hovered, setHovered] = createSignal<Hovered | null>(null);
  const [taken, setTaken] = createSignal<ReadonlyArray<Taken>>([]);
  const findTaken = (iframe: HTMLIFrameElement) => {
    const marked = iframe.contentDocument?.querySelectorAll<HTMLElement>("[data-from]") ?? [];
    setTaken(
      [...marked].flatMap((element) => {
        const source = props.sourceOf(element.dataset.from ?? "");
        const box = element.getBoundingClientRect();
        return source && box.width > 0 ? [{ box: { x: box.left, y: box.top, width: box.width, height: box.height }, source }] : [];
      }),
    );
  };
  const version = () => versionOf(props.frame, props.parts);
  // the iframe showing, the one it is fading in over, and what each holds
  const [front, setFront] = createSignal<number | null>(null);
  const [under, setUnder] = createSignal<number | "outline" | null>(null);
  const [held, setHeld] = createSignal<ReadonlyArray<Held | null>>([null, null]);
  let loading: { readonly index: number; readonly held: Held } | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(settle));
  const shownFrame = () => {
    const index = front();
    return index === null ? undefined : iframes[index];
  };

  // every change to the frame or the parts is a new page, drawn in the iframe not showing
  createEffect(
    () => (props.frame.stage === "outline" ? null : { page: pageOf(props.frame, props.parts), held: { version: version(), stage: props.frame.stage } }),
    (next) => {
      if (!next) {
        loading = null;
        setFront(null);
        return;
      }
      const showing = front();
      if (showing !== null && held()[showing]?.version === next.held.version) return;
      const index = showing === 0 ? 1 : 0;
      loading = { index, held: next.held };
      iframes[index]!.srcdoc = next.page;
    },
  );

  const measure = (iframe: HTMLIFrameElement, of: string) => {
    const document = iframe.contentDocument;
    if (!document?.body || props.measured?.version === of || of !== version()) return;
    props.onMeasure(measurePage(document, of, props.box.height));
  };
  // once loaded, the new pass fades in over what was showing, then that is let go
  const loaded = (index: number) => {
    if (loading?.index !== index) return;
    const came = loading.held;
    loading = null;
    const iframe = iframes[index]!;
    clearTimeout(settle);
    setUnder(front() ?? "outline");
    setHeld((each) => each.map((old, at) => (at === index ? came : old)));
    setFront(index);
    props.onIframe(iframe);
    // a link would take the iframe off its page: in play it goes nowhere, as nothing loads
    iframe.contentDocument?.addEventListener("click", (event) => {
      // the iframe's elements are of its own window: instanceof Element is false for them
      const target = event.target as Element | null;
      const link = typeof target?.closest === "function" ? target.closest("a[href]") : null;
      if (link && !link.getAttribute("href")!.startsWith("#")) event.preventDefault();
    });
    // a key pressed in the page, outside its fields, is the canvas's: P, V, Esc still pick tools; Esc leaves a field too
    iframe.contentDocument?.addEventListener("keydown", (event) => {
      const target = event.target as HTMLElement | null;
      const typing = typeof target?.closest === "function" && target.closest("input, textarea, select, [contenteditable]") !== null;
      if (typing && event.key !== "Escape") return;
      if (typing) target!.blur();
      // one the canvas took (⌘ + zooms it) is not the browser's too
      if (!document.body.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, code: event.code, shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, bubbles: true, cancelable: true }))) event.preventDefault();
    });
    // a pinch over the page in play zooms the canvas, not the browser's page
    iframe.contentDocument?.addEventListener("wheel", (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = iframe.getBoundingClientRect();
      const scale = box.width / iframe.offsetWidth;
      iframe.dispatchEvent(new WheelEvent("wheel", { deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode, clientX: box.left + event.clientX * scale, clientY: box.top + event.clientY * scale, ctrlKey: event.ctrlKey, metaKey: event.metaKey, bubbles: true, cancelable: true }));
    }, { passive: false });
    // what it took moves with the page as it scrolls in play
    let looking = 0;
    iframe.contentDocument?.addEventListener("scroll", () => {
      cancelAnimationFrame(looking);
      looking = requestAnimationFrame(() => findTaken(iframe));
    }, { capture: true });
    settle = setTimeout(() => setUnder(null), FADE_MS + 50);
    // after fonts, so text is measured as it shows
    void iframe.contentDocument?.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        measure(iframe, came.version);
        findTaken(iframe);
      }),
    );
  };
  const hover = (event: PointerEvent) => {
    if (props.playing) return setHovered(null);
    const document = shownFrame()?.contentDocument;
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
    <section class="canvas-frame" data-who={props.who} data-playing={props.playing ? "" : undefined} data-device={props.frame.device} data-stage={props.frame.stage} aria-label={props.frame.name} style={{ transform: `translate(${props.box.x}px, ${props.box.y - FRAME_HEAD}px)`, width: `${props.box.width}px` }}>
      <h3 class="canvas-frame-name">{props.frame.name}</h3>
      {/* a picture of a frame: its controls are drawn, not used, so no agent is offered them */}
      <div ref={view} class="canvas-frame-view" data-agent-hidden data-theme={props.frame.theme} style={{ height: `${props.box.height}px` }} onPointerMove={hover} onPointerLeave={() => setHovered(null)}>
        <Show when={front() === null || under() === "outline"}>
          <div class="canvas-frame-outline" />
        </Show>
        <For each={[0, 1]}>
          {(index) => (
            <iframe
              ref={(element) => {
                iframes[index] = element;
              }}
              class="canvas-frame-page"
              title={props.frame.name}
              sandbox="allow-same-origin"
              tabindex={props.playing && front() === index ? 0 : -1}
              aria-hidden={front() === index ? undefined : "true"}
              data-front={front() === index ? "" : undefined}
              data-under={under() === index ? "" : undefined}
              data-stage={held()[index]?.stage}
              onLoad={() => loaded(index)}
            />
          )}
        </For>
        <For each={taken()}>
          {(each) => (
            <div class="canvas-frame-from" style={{ transform: `translate(${each.box.x}px, ${each.box.y}px)`, width: `${each.box.width}px`, height: `${each.box.height}px`, "--who": each.source.color, "--zoom": String(props.zoom) }}>
              <span class="canvas-frame-from-tag" title={`From ${each.source.name}'s ${each.source.label}`}>
                {each.source.label}
              </span>
            </div>
          )}
        </For>
        <Show when={props.box.height > fold()}>
          <div class="canvas-frame-fold" style={{ "margin-top": `${fold()}px` }}>
            <span>fold</span>
          </div>
        </Show>
        <Show when={hovered()}>
          {(element) => (
            <div class="canvas-frame-hover" style={{ transform: `translate(${element().box.x}px, ${element().box.y}px)`, width: `${element().box.width}px`, height: `${element().box.height}px`, "--zoom": String(props.zoom) }}>
              <span class="canvas-frame-hover-tag">
                {element().name} · {Math.round(element().box.width)}×{Math.round(element().box.height)}
              </span>
            </div>
          )}
        </Show>
      </div>
    </section>
  );
}
