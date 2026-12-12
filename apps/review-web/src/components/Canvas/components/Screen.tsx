import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { DEVICES, SCREEN_HEAD, versionOf, type Box, type DesignPart, type Screen as ScreenData, type ScreenMeasure, type ScreenStage } from "~/canvasData";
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
// nothing in it is pressed and the canvas still pans. While the person
// plays, the page showing takes the pointer and the keys: its buttons press,
// its fields take text, it scrolls, and nothing in it leaves the page.
//
// What a screen took from someone else's proposal (data-from="K1") is
// outlined in that person's colour and tagged with where it came from.
//
// A screen being drawn in passes shows how far it has come: an outline is
// its empty device, shimmering; a rough one is drawn blurred, and comes into
// focus when it is drawn in detail. Each new pass is drawn in a second frame
// behind the one showing and fades in over it once loaded, so a redraw never
// blanks the screen.

/** What one of the screen's two frames holds. */
interface Held {
  readonly version: string;
  readonly stage: ScreenStage | undefined;
}

/** How long a new pass takes to fade in over the last. */
const FADE_MS = 450;

interface Hovered {
  readonly box: Box;
  readonly name: string;
}

/** A proposal something was taken from: its label, its maker and their colour. */
export interface Source {
  readonly label: string;
  readonly name: string;
  readonly color: string;
}

interface Taken {
  readonly box: Box;
  readonly source: Source;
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
  /** Whether the person is using the screens rather than moving around them. */
  readonly playing: boolean;
  /** The proposal a data-from names; none for one not on the canvas. */
  readonly sourceOf: (label: string) => Source | undefined;
}): JSX.Element {
  let view: HTMLDivElement | undefined;
  const frames: HTMLIFrameElement[] = [];
  const fold = () => DEVICES[props.screen.device].height;
  const [hovered, setHovered] = createSignal<Hovered | null>(null);
  const [taken, setTaken] = createSignal<ReadonlyArray<Taken>>([]);
  const findTaken = (frame: HTMLIFrameElement) => {
    const marked = frame.contentDocument?.querySelectorAll<HTMLElement>("[data-from]") ?? [];
    setTaken(
      [...marked].flatMap((element) => {
        const source = props.sourceOf(element.dataset.from ?? "");
        const box = element.getBoundingClientRect();
        return source && box.width > 0 ? [{ box: { x: box.left, y: box.top, width: box.width, height: box.height }, source }] : [];
      }),
    );
  };
  const version = () => versionOf(props.screen, props.parts);
  // the frame showing, the one it is fading in over, and what each holds
  const [front, setFront] = createSignal<number | null>(null);
  const [under, setUnder] = createSignal<number | "outline" | null>(null);
  const [held, setHeld] = createSignal<ReadonlyArray<Held | null>>([null, null]);
  let loading: { readonly index: number; readonly held: Held } | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(settle));
  const shownFrame = () => {
    const index = front();
    return index === null ? undefined : frames[index];
  };

  // every change to the screen or the parts is a new page, drawn in the frame not showing
  createEffect(
    () => (props.screen.stage === "outline" ? null : { page: pageOf(props.screen, props.parts), held: { version: version(), stage: props.screen.stage } }),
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
      frames[index]!.srcdoc = next.page;
    },
  );

  const measure = (frame: HTMLIFrameElement, of: string) => {
    const document = frame.contentDocument;
    if (!document?.body || props.measured?.version === of || of !== version()) return;
    props.onMeasure(measurePage(document, of, props.box.height));
  };
  // once loaded, the new pass fades in over what was showing, then that is let go
  const loaded = (index: number) => {
    if (loading?.index !== index) return;
    const came = loading.held;
    loading = null;
    const frame = frames[index]!;
    clearTimeout(settle);
    setUnder(front() ?? "outline");
    setHeld((each) => each.map((old, at) => (at === index ? came : old)));
    setFront(index);
    props.onFrame(frame);
    // a link would take the frame off its page: in play it goes nowhere, as nothing loads
    frame.contentDocument?.addEventListener("click", (event) => {
      // the frame's elements are of its own window: instanceof Element is false for them
      const target = event.target as Element | null;
      const link = typeof target?.closest === "function" ? target.closest("a[href]") : null;
      if (link && !link.getAttribute("href")!.startsWith("#")) event.preventDefault();
    });
    // a key pressed in the page, outside its fields, is the canvas's: P, V, Esc still pick tools; Esc leaves a field too
    frame.contentDocument?.addEventListener("keydown", (event) => {
      const target = event.target as HTMLElement | null;
      const typing = typeof target?.closest === "function" && target.closest("input, textarea, select, [contenteditable]") !== null;
      if (typing && event.key !== "Escape") return;
      if (typing) target!.blur();
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, code: event.code, shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey, bubbles: true, cancelable: true }));
    });
    // what it took moves with the page as it scrolls in play
    let looking = 0;
    frame.contentDocument?.addEventListener("scroll", () => {
      cancelAnimationFrame(looking);
      looking = requestAnimationFrame(() => findTaken(frame));
    }, { capture: true });
    settle = setTimeout(() => setUnder(null), FADE_MS + 50);
    // after fonts, so text is measured as it shows
    void frame.contentDocument?.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        measure(frame, came.version);
        findTaken(frame);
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
    <section class="canvas-screen" data-playing={props.playing ? "" : undefined} data-device={props.screen.device} data-stage={props.screen.stage} aria-label={props.screen.name} style={{ transform: `translate(${props.box.x}px, ${props.box.y - SCREEN_HEAD}px)`, width: `${props.box.width}px` }}>
      <h3 class="canvas-screen-name">{props.screen.name}</h3>
      {/* a picture of a screen: its controls are drawn, not used, so no agent is offered them */}
      <div ref={view} class="canvas-screen-view" data-agent-hidden data-theme={props.screen.theme} style={{ height: `${props.box.height}px` }} onPointerMove={hover} onPointerLeave={() => setHovered(null)}>
        <Show when={front() === null || under() === "outline"}>
          <div class="canvas-screen-outline" />
        </Show>
        <For each={[0, 1]}>
          {(index) => (
            <iframe
              ref={(element) => {
                frames[index] = element;
              }}
              class="canvas-screen-page"
              title={props.screen.name}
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
            <div class="canvas-screen-from" style={{ transform: `translate(${each.box.x}px, ${each.box.y}px)`, width: `${each.box.width}px`, height: `${each.box.height}px`, "--who": each.source.color, "--zoom": String(props.zoom) }}>
              <span class="canvas-screen-from-tag" title={`From ${each.source.name}'s ${each.source.label}`}>
                {each.source.label}
              </span>
            </div>
          )}
        </For>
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
