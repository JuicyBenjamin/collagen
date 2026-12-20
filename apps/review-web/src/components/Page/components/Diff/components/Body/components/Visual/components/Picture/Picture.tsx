import { createSignal, For, onCleanup, Show } from "solid-js";
import type { VisualPart } from "~/data";
import { placePicture, type PicturePlacement } from "~/placePicture";
import { Contract } from "./components/Contract";
import { Node } from "./components/Node";

/** A part as one picture: its nodes in their kinds' shapes, left to right
 *  from the start dot to the end ring (top down where the room is too
 *  narrow), the way through on one line, a failing link dashed. Each node
 *  and each link's words are drawn, measured, then placed by a layered
 *  drawing (placePicture). A function's contract opens under it. */
export function Picture(props: { part: VisualPart }) {
  const ends = () => (["start", "end"] as const).filter((end) => props.part.links.some((link) => link.from === end || link.to === end));
  const holds = (id: string) => props.part.nodes.some((node) => node.in === id);
  // how deep a node sits in elements: holders are drawn first, behind what they hold
  const depth = (id: string | undefined): number => {
    let count = 0;
    for (let at = props.part.nodes.find((node) => node.id === id); at?.in !== undefined && count <= props.part.nodes.length; at = props.part.nodes.find((node) => node.id === at!.in)) count += 1;
    return count;
  };
  const drawn = () => [...props.part.nodes].sort((one, other) => depth(one.id) - depth(other.id) || Number(holds(other.id)) - Number(holds(one.id)));
  // the way through: the fewest links from the start to the end, failures left out
  const way = (): ReadonlyArray<string> => {
    const from = ends().includes("start") ? "start" : props.part.nodes[0]?.id;
    if (from === undefined) return [];
    const came = new Map<string, string | null>([[from, null]]);
    const queue = [from];
    let last = from;
    for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
      last = at;
      if (at === "end") break;
      for (const link of props.part.links)
        if (link.from === at && !link.fails && !came.has(link.to)) {
          came.set(link.to, at);
          queue.push(link.to);
        }
    }
    const path: Array<string> = [];
    for (let step: string | null | undefined = came.has("end") ? "end" : last; step != null; step = came.get(step)) path.unshift(step);
    return path;
  };
  const [placed, setPlaced] = createSignal<PicturePlacement | null>(null);
  const [open, setOpen] = createSignal<string | null>(null);
  // the contract last opened stays drawn while it closes
  const [last, setLast] = createSignal<string | null>(null);
  let host: HTMLDivElement | undefined;
  let asked = "";
  const measure = async () => {
    if (!host) return;
    const gap = Number.parseFloat(getComputedStyle(host).columnGap) || 24;
    const sizeOf = (element: Element | null) => (element instanceof HTMLElement ? { width: element.offsetWidth, height: element.offsetHeight } : { width: 0, height: 0 });
    const pad = Number.parseFloat(getComputedStyle(host).rowGap) || 8;
    // a holder is as big as its words at least; its words sit on top of what it holds
    const heads = new Map(props.part.nodes.filter((node) => holds(node.id)).map((node) => [node.id, sizeOf(host!.querySelector(`[data-head="${CSS.escape(node.id)}"]`))]));
    const nodes = [
      ...ends().map((id) => ({ id, ...sizeOf(host!.querySelector(`[data-end="${id}"]`)) })),
      ...props.part.nodes.map((node) => {
        const head = heads.get(node.id);
        return { id: node.id, ...(node.in !== undefined ? { in: node.in } : {}), ...(head ? { width: head.width + pad * 2, height: head.height + pad * 2 } : sizeOf(host!.querySelector(`[data-node="${CSS.escape(node.id)}"]`))) };
      }),
    ];
    const labels = props.part.links.map((link, index) => (link.label ? { ...sizeOf(host!.querySelector(`[data-link="${index}"]`)), text: link.label } : undefined));
    const room = host.parentElement?.clientWidth ?? 0;
    const question = JSON.stringify([gap, room, nodes, labels]);
    if (question === asked) return;
    asked = question;
    const place = (down: boolean) => placePicture(nodes, props.part.links, (index) => labels[index], (id) => (heads.get(id)?.height ?? 0) + pad, gap, way(), down);
    // left to right where it fits, else top down
    const across = await place(false);
    const done = across.width > room ? await place(true) : across;
    if (question === asked) setPlaced(done);
  };
  const watch = (element: HTMLDivElement) => {
    host = element;
    const observer = new ResizeObserver(() => void measure());
    if (element.parentElement) observer.observe(element.parentElement);
    for (const each of element.querySelectorAll(".visual-node:not(.holds), [data-head], [data-end], [data-link]")) observer.observe(each);
    onCleanup(() => observer.disconnect());
    void measure();
  };
  const shape = (points: ReadonlyArray<readonly [number, number]>) => points.map(([across, down], at) => `${at === 0 ? "M" : "L"}${across} ${down}`).join(" ");
  const at = (spot: { readonly x: number; readonly y: number } | undefined) => (spot ? { transform: `translate(${spot.x}px, ${spot.y}px)` } : {});
  const opened = () => props.part.nodes.find((node) => node.id === last() && node.contract);
  return (
    <div class="visual-picture">
      <div class="visual-stage" ref={watch} style={placed() ? { width: `${placed()!.width}px`, height: `${placed()!.height}px` } : {}}>
        <For each={drawn()}>{(node) => <Node node={node} holds={holds(node.id)} box={placed()?.nodes.get(node.id)} open={open() === node.id} onOpen={() => {
              setLast(node.id);
              setOpen(open() === node.id ? null : node.id);
            }} />}</For>
        <For each={ends()}>{(end) => <span class={["visual-end", end, { placed: placed() !== null }]} data-end={end} style={at(placed()?.nodes.get(end))} />}</For>
        <svg class="visual-links" width={placed()?.width ?? 0} height={placed()?.height ?? 0} aria-hidden="true">
          <defs>
            <marker id="visual-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
              <path d="M0 0L8 4L0 8z" />
            </marker>
          </defs>
          <For each={placed()?.links ?? []}>{(link, index) => <path class={{ fails: props.part.links[index()]?.fails === true }} d={shape(link.points)} marker-end="url(#visual-arrow)" />}</For>
        </svg>
        <For each={props.part.links}>
          {(link, index) => (
            <Show when={link.label}>
              {(words) => (
                <span class={["visual-link-label", { placed: placed() !== null }]} data-link={index()} style={at(placed()?.links[index()]?.label)}>
                  {words()}
                </span>
              )}
            </Show>
          )}
        </For>
      </div>
      <div class={["visual-opens", { open: open() !== null }]}>
        <div>
          <Show when={opened()}>{(node) => <Contract name={node().label} contract={node().contract!} />}</Show>
        </div>
      </div>
    </div>
  );
}
