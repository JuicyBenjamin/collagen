import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import type { VisualPicture } from "~/data";
import { placePicture, wrapPicture, type PicturePlacement } from "~/placePicture";
import { Node } from "./components/Node";

// Across is order in time. A picture too wide for its room wraps to the
// next line like text, still left to right; it turns top down only when one
// of its steps alone is wider than the room, and then every picture on the
// page turns with it, never one alone: the pictures that cannot wrap.
const [narrow, setNarrow] = createSignal<ReadonlySet<symbol>>(new Set());
const mark = (picture: symbol, cannot: boolean) => {
  if (narrow().has(picture) === cannot) return;
  const next = new Set(narrow());
  if (cannot) next.add(picture);
  else next.delete(picture);
  setNarrow(next);
};

/** A picture: its nodes in their kinds' shapes, left to right from the
 *  start dot to the end ring, wrapped like text where the room is narrow,
 *  the way through on one line, a failing link dashed below its step. Each
 *  node and each link's words are drawn, measured, then placed by a
 *  layered drawing (placePicture). */
export function Picture(props: { picture: VisualPicture }) {
  const me = Symbol("picture");
  onCleanup(() => mark(me, false));
  const ends = () =>
    (["start", "end"] as const).filter((end) =>
      props.picture.links.some((link) => link.from === end || link.to === end),
    );
  // the way through: the fewest links from the start to the end, failures left out
  const way = (): ReadonlyArray<string> => {
    const from = ends().includes("start") ? "start" : props.picture.nodes[0]?.id;
    if (from === undefined) return [];
    const came = new Map<string, string | null>([[from, null]]);
    const queue = [from];
    let last = from;
    for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
      last = at;
      if (at === "end") break;
      for (const link of props.picture.links)
        if (link.from === at && !link.fails && !came.has(link.to)) {
          came.set(link.to, at);
          queue.push(link.to);
        }
    }
    const path: Array<string> = [];
    for (
      let step: string | null | undefined = came.has("end") ? "end" : last;
      step != null;
      step = came.get(step)
    )
      path.unshift(step);
    return path;
  };
  const [placed, setPlaced] = createSignal<PicturePlacement | null>(null);
  let host: HTMLDivElement | undefined;
  let asked = "";
  const measure = async () => {
    if (!host) return;
    const gap = Number.parseFloat(getComputedStyle(host).columnGap) || 24;
    const sizeOf = (element: Element | null) =>
      element instanceof HTMLElement
        ? { width: element.offsetWidth, height: element.offsetHeight }
        : { width: 0, height: 0 };
    const nodes = [
      ...ends().map((id) => ({
        id,
        ...sizeOf(host!.querySelector(`[data-end="${id}"]`)),
      })),
      ...props.picture.nodes.map((node) => {
        const box = host!.querySelector(`[data-node="${CSS.escape(node.id)}"]`);
        // a button inside a scene: its links leave from the button's row
        const button = box?.querySelector("[data-button]");
        const out =
          box && button
            ? Math.round(
                button.getBoundingClientRect().top +
                  button.getBoundingClientRect().height / 2 -
                  box.getBoundingClientRect().top,
              )
            : undefined;
        return {
          id: node.id,
          ...sizeOf(box ?? null),
          ...(out !== undefined ? { out } : {}),
        };
      }),
    ];
    const labels = props.picture.links.map((link, index) =>
      link.label
        ? {
            ...sizeOf(host!.querySelector(`[data-link="${index}"]`)),
            text: link.label,
          }
        : undefined,
    );
    const room = host.parentElement?.clientWidth ?? 0;
    const down = narrow().size > 0;
    const question = JSON.stringify([gap, room, nodes, labels, down]);
    if (question === asked) return;
    asked = question;
    const place = (down: boolean) =>
      placePicture(nodes, props.picture.links, (index) => labels[index], gap, way(), down);
    const across = await place(false);
    const wrapped = wrapPicture(across, props.picture.links, (index) => labels[index], room, gap);
    if (question !== asked) return;
    mark(me, wrapped === null);
    const done = narrow().size > 0 ? await place(true) : (wrapped ?? across);
    if (question === asked) setPlaced(done);
  };
  const watch = (element: HTMLDivElement) => {
    host = element;
    const observer = new ResizeObserver(() => void measure());
    if (element.parentElement) observer.observe(element.parentElement);
    for (const each of element.querySelectorAll(
      ".visual-node, [data-end], [data-link], [data-button]",
    ))
      observer.observe(each);
    onCleanup(() => observer.disconnect());
    void measure();
  };
  // every picture turns together: one that cannot wrap turns them all
  createEffect(
    () => narrow().size > 0,
    () => void measure(),
  );
  const shape = (points: ReadonlyArray<readonly [number, number]>) =>
    points.map(([across, down], at) => `${at === 0 ? "M" : "L"}${across} ${down}`).join(" ");
  const at = (spot: { readonly x: number; readonly y: number } | undefined) =>
    spot ? { transform: `translate(${spot.x}px, ${spot.y}px)` } : {};
  return (
    <div class="visual-picture">
      <div
        class="visual-stage"
        ref={watch}
        style={placed() ? { width: `${placed()!.width}px`, height: `${placed()!.height}px` } : {}}
      >
        <For each={props.picture.nodes}>
          {(node) => <Node node={node} box={placed()?.nodes.get(node.id)} />}
        </For>
        <For each={ends()}>
          {(end) => (
            <span
              class={["visual-end", end, { placed: placed() !== null }]}
              data-end={end}
              style={at(placed()?.nodes.get(end))}
            />
          )}
        </For>
        <svg
          class="visual-links"
          width={placed()?.width ?? 0}
          height={placed()?.height ?? 0}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="visual-arrow"
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="8"
              markerHeight="8"
              orient="auto"
            >
              <path d="M0 0L8 4L0 8z" />
            </marker>
          </defs>
          <For each={placed()?.links ?? []}>
            {(link, index) => (
              <path
                class={{ fails: props.picture.links[index()]?.fails === true }}
                d={shape(link.points)}
                marker-end="url(#visual-arrow)"
              />
            )}
          </For>
        </svg>
        <For each={props.picture.links}>
          {(link, index) => (
            <Show when={link.label}>
              {(words) => (
                <span
                  class={["visual-link-label", { placed: placed() !== null }]}
                  data-link={index()}
                  style={at(placed()?.links[index()]?.label)}
                >
                  {words()}
                </span>
              )}
            </Show>
          )}
        </For>
      </div>
    </div>
  );
}
