import { createSignal, onCleanup } from "solid-js";
import { DEVICES, partKey, type CanvasPart } from "~/canvasData";
import { nameOf, pageOf } from "~/canvasPage";
import { Appear } from "~/components/Appear";
import type { FrameDrawn } from "~/data";
import { spacePx } from "~/lengths";

/** What a cut is around: an element of the frame, where the page measured it
 *  (its path, and how it is written, to know it is still the same), or a
 *  shared part wherever the frame puts it. */
export type Focus = { readonly kind: "element"; readonly path: string; readonly name: string; readonly label?: string } | { readonly kind: "part"; readonly name: string };

/** How much of what is around a spot shows with it, in canvas units. */
const AROUND = 48;
/** The tallest a drawing stands, in steps of --spacing, unless asked smaller. */
const MOST_TALL = 80;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The elements a focus names in a drawn page: none when it is gone from it. */
function focused(document: Document, focus: Focus): ReadonlyArray<Element> {
  if (focus.kind === "part") {
    // a part's wrapper is display: contents: what it draws is its children
    const wrapper = document.querySelector(`[data-part="${CSS.escape(partKey(focus.name))}"]`);
    return wrapper ? [...wrapper.children].filter((child) => child.getBoundingClientRect().width > 0 || child.getBoundingClientRect().height > 0) : [];
  }
  let at: Element | undefined = document.body;
  for (const index of focus.path.split(".")) at = at?.children[Number(index)];
  return at && nameOf(at) === focus.name ? [at] : [];
}

/** A frame drawn as the canvas draws it, cut down to what a decision was
 *  about: above its fold (or to where a short page ends), or around an element or a part, outlined, with a
 *  little of the page around it. The spot gone from the frame (it was drawn
 *  again) shows the frame and says so. `path`: the canvas there, a click
 *  away; none where the drawing sits inside something that is itself a
 *  control. `tall`: the most it stands, in steps of --spacing. `least`: the
 *  smallest it is drawn, so it stays readable: past that, its top left is cut
 *  to the room. */
export function Cropped(props: { frame: Pick<FrameDrawn, "name" | "device" | "theme" | "html" | "css">; parts: ReadonlyArray<CanvasPart>; path?: string; focus?: Focus; tall?: number; least?: number }) {
  const device = DEVICES[props.frame.device];
  const fold: Box = { x: 0, y: 0, width: device.width, height: device.height };
  const [cut, setCut] = createSignal<Box>(fold);
  const [page, setPage] = createSignal(device.height);
  const [gone, setGone] = createSignal(false);
  const [room, setRoom] = createSignal(0);
  const observer = new ResizeObserver((entries) => {
    const measured = Math.floor(entries[0]?.contentRect.width ?? 0);
    if (measured > 0) setRoom(measured);
  });
  onCleanup(() => observer.disconnect());
  // as wide as the column lets it, no taller than a drawing stands, never larger than drawn, nor smaller than readable
  const tallPx = () => spacePx(props.tall ?? MOST_TALL);
  const scale = () => Math.min(Math.max(Math.min(room() / cut().width, tallPx() / cut().height), props.least ?? 0), 1);
  const read = (iframe: HTMLIFrameElement) => {
    const document = iframe.contentDocument;
    if (!document) return;
    const height = Math.max(device.height, document.documentElement.scrollHeight);
    setPage(height);
    const found = props.focus ? focused(document, props.focus) : [];
    if (found.length === 0) {
      if (props.focus) setGone(true);
      // a page shorter than its device: down to where it ends, not a blank fold
      const end = Math.max(0, ...[...document.body.children].map((child) => child.getBoundingClientRect().bottom));
      if (end > 0 && end + AROUND < device.height) setCut({ ...fold, height: end + AROUND });
      return;
    }
    const rects = found.map((element) => element.getBoundingClientRect());
    const left = Math.min(...rects.map((rect) => rect.left));
    const top = Math.min(...rects.map((rect) => rect.top));
    const right = Math.max(...rects.map((rect) => rect.right));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    const from = { x: Math.max(0, left - AROUND), y: Math.max(0, top - AROUND) };
    setCut({ ...from, width: Math.min(device.width, right + AROUND) - from.x, height: Math.min(height, bottom + AROUND) - from.y });
    // the spot outlined in the page's own accent, drawn by the frame itself
    const accent = getComputedStyle(window.document.documentElement).getPropertyValue("--color-primary").trim() || "currentColor";
    const style = document.createElement("style");
    style.textContent = `[data-decided] { outline: 3px solid ${accent}; outline-offset: 2px; }`;
    document.head.append(style);
    for (const element of found) element.setAttribute("data-decided", "");
  };
  const size = () => ({ width: `${Math.min(cut().width * scale(), room() || Number.POSITIVE_INFINITY)}px`, height: `${Math.min(cut().height * scale(), tallPx())}px` });
  // one frame, whether it is a link or not: drawn again, it would load again
  const drawn = (
    <iframe
      title={props.frame.name}
      // the page reads the frame's document to find the spot: nothing in it runs
      sandbox="allow-same-origin"
      tabindex={-1}
      srcdoc={pageOf(props.frame, props.parts)}
      onLoad={(event) => read(event.currentTarget)}
      style={{ width: `${device.width}px`, height: `${page()}px`, transform: `scale(${scale()}) translate(${-cut().x}px, ${-cut().y}px)` }}
    />
  );
  const what = () => (props.focus?.kind === "part" ? `Part ${props.focus.name}` : props.focus ? `“${props.focus.label ?? props.focus.name}”` : "");
  return (
    <div class="design-view" ref={(placed) => observer.observe(placed)}>
      <Appear when={gone()}>{() => <p class="stale">{what()} is gone from the frame; the frame as it is now.</p>}</Appear>
      {props.path ? (
        <a class="design-frame" href={props.path} title={props.frame.name} style={size()}>
          {drawn}
        </a>
      ) : (
        <span class="design-frame" style={size()}>
          {drawn}
        </span>
      )}
    </div>
  );
}
