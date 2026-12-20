import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { ToggleGroup } from "@ui-sdk/solid/toggle";
import { graphOf, type Picture, type PictureLine } from "~/picture";
import { placeOf, type Placement } from "~/diagramPlace";
import { Beside } from "./components/Beside";
import { Box } from "./components/Box";
import { Shelf } from "./components/Shelf";

/** What the review built: one box per decision or fork with code in it, a
 *  layered drawing (placeOf): each box right of the boxes whose code it uses,
 *  ordered so as few lines cross as can be, a line straight where its boxes
 *  stand level, lines into one box joined. A box touching most others draws
 *  no lines: it says how many it touches, and picked, lights them. Boxes no
 *  line reaches sit side by side under the drawing. One box is picked — at
 *  first the one with the most lines — its lines lit, and beside the diagram
 *  what it is, its code and what it uses and what uses it. The files no
 *  decision names are folded under it. */
export function Diagram(props: { picture: Picture }) {
  const graph = createMemo(() => graphOf(props.picture));
  const boxes = createMemo(() => new Map(props.picture.boxes.map((box) => [box.id, box])));
  const held = () => new Set(props.picture.boxes.flatMap((box) => box.code.map((span) => span.file))).size;
  // a file by its name, and its folder too where another file a box holds has the same name
  const label = createMemo(() => {
    const name = (file: string) => file.slice(file.lastIndexOf("/") + 1);
    const count = new Map<string, number>();
    for (const file of new Set(props.picture.boxes.flatMap((box) => box.code.map((span) => span.file)))) count.set(name(file), (count.get(name(file)) ?? 0) + 1);
    return (file: string) => ((count.get(name(file)) ?? 0) > 1 ? file.split("/").slice(-2).join("/") : name(file));
  });
  const first = createMemo(() => {
    const lines = new Map<string, number>();
    for (const line of graph().lines) for (const end of [line.from, line.to]) lines.set(end, (lines.get(end) ?? 0) + 1);
    return props.picture.boxes.reduce<string | null>((best, box) => (best === null || (lines.get(box.id) ?? 0) > (lines.get(best) ?? 0) ? box.id : best), null);
  });
  const [picked, setPicked] = createSignal<string | null>(null);
  // what the reader picked while the picture still has it, else the first
  const chosen = () => {
    const id = picked();
    return id !== null && boxes().has(id) ? id : first();
  };

  // The drawing, worked out from the boxes' sizes: first how many layers, so
  // each box is as wide as the room allows; then, the boxes drawn that wide
  // and measured, where each stands and how the lines run. Again whenever
  // the room or a box's size moves.
  const [wide, setWide] = createSignal<number | null>(null);
  const [placed, setPlaced] = createSignal<Placement | null>(null);
  let host: HTMLDivElement | undefined;
  let observer: ResizeObserver | undefined;
  let asked = "";
  const measure = async () => {
    if (!host) return;
    const room = host.clientWidth;
    const gap = parseFloat(getComputedStyle(host).columnGap) || 24;
    const ids = graph().joined;
    if (ids.length === 0) return;
    const least = gap * 4.5;
    const most = gap * 13;
    const width = wide();
    if (width === null) {
      const { layers } = await placeOf(graph(), () => ({ width: least, height: least }), gap);
      setWide(Math.min(most, Math.max(least, (room - (layers - 1) * gap * 2.5) / layers)));
      return;
    }
    const cards = new Map([...host.querySelectorAll<HTMLElement>("[data-place]")].map((card) => [card.dataset.place!, card]));
    if (ids.some((id) => cards.get(id)?.offsetWidth !== Math.round(width))) return;
    const sizes = new Map(ids.map((id) => [id, { width: Math.round(width), height: cards.get(id)!.offsetHeight }]));
    const question = JSON.stringify([room, gap, [...sizes]]);
    if (question === asked) return;
    asked = question;
    const done = await placeOf(graph(), (id) => sizes.get(id)!, gap);
    if (question !== asked) return;
    // wider than the room: narrower boxes, and again
    if (done.width > room + 1 && width > least) {
      setWide(Math.max(least, width - (done.width - room) / done.layers));
      return;
    }
    setPlaced(done);
  };
  const watch = (element: HTMLDivElement) => {
    host = element;
    observer = new ResizeObserver(() => void measure());
    observer.observe(element);
    for (const each of element.querySelectorAll("[data-place]")) observer.observe(each);
    onCleanup(() => observer?.disconnect());
  };
  const card = (element: HTMLDivElement) => {
    observer?.observe(element);
    onCleanup(() => observer?.unobserve(element));
  };

  const lit = (line: PictureLine) => line.from === chosen() || line.to === chosen();
  const shape = (points: ReadonlyArray<readonly [number, number]>) => points.map(([across, down], at) => `${at === 0 ? "M" : "L"}${across} ${down}`).join(" ");
  const touched = (id: string) => graph().hubs.get(chosen() ?? "")?.includes(id) ?? false;
  const boxOf = (id: string) => (
    <Show when={boxes().get(id)}>{(box) => <Box box={box()} chosen={box().id === chosen()} touched={touched(box().id)} touches={graph().hubs.get(box().id)?.length} onPick={() => setPicked(box().id)} />}</Show>
  );

  return (
    <div class="code-diagram">
      <div class="diagram-layout">
        <div class="diagram-main">
          <p class="diagram-note">{`${props.picture.boxes.length} ${props.picture.boxes.length === 1 ? "decision" : "decisions"}, ${held()} ${held() === 1 ? "file" : "files"}`}</p>
          <ToggleGroup class="diagram-pick" aria-label="What was built" value={chosen() === null ? [] : [chosen()!]} onValueChange={([id]) => id !== undefined && setPicked(id)}>
            <Show when={graph().joined.length > 0}>
              {/* the boxes where the drawing puts them, hidden until it has; the lines in the gaps between them */}
              <div class="diagram-graph" ref={watch} style={{ height: `${placed()?.height ?? 0}px` }}>
                <svg class="diagram-lines" width={placed()?.width ?? 0} height={placed()?.height ?? 0} aria-hidden="true">
                  <defs>
                    <marker id="diagram-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                      <path d="M0 0 L8 4 L0 8 z" />
                    </marker>
                    <marker id="diagram-arrow-lit" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                      <path class="lit" d="M0 0 L8 4 L0 8 z" />
                    </marker>
                  </defs>
                  <For each={(placed()?.lines ?? []).filter((path) => !lit(path.line))}>{(path) => <path d={shape(path.points)} data-from={path.line.to} data-to={path.line.from} marker-end="url(#diagram-arrow)" />}</For>
                  <For each={(placed()?.lines ?? []).filter((path) => lit(path.line))}>{(path) => <path class="lit" d={shape(path.points)} data-from={path.line.to} data-to={path.line.from} marker-end="url(#diagram-arrow-lit)" />}</For>
                </svg>
                <For each={graph().joined}>
                  {(id) => (
                    <div
                      class={["diagram-place", { placed: placed()?.boxes.has(id) ?? false }]}
                      data-place={id}
                      ref={card}
                      style={{ width: wide() === null ? undefined : `${Math.round(wide()!)}px`, transform: `translate(${placed()?.boxes.get(id)?.x ?? 0}px, ${placed()?.boxes.get(id)?.y ?? 0}px)` }}
                    >
                      {boxOf(id)}
                    </div>
                  )}
                </For>
              </div>
            </Show>
            <Show when={graph().alone.length > 0}>
              <div class="diagram-alone">
                <For each={graph().alone}>{(id) => boxOf(id)}</For>
              </div>
            </Show>
          </ToggleGroup>
          <Shelf loose={props.picture.loose} />
        </div>
        {/* after the diagram, so on a narrow page it sticks over it at the window's foot */}
        <Show when={chosen() === null ? undefined : boxes().get(chosen()!)}>{(box) => <Beside box={box()} lines={props.picture.lines} boxes={boxes()} label={label()} onPick={setPicked} />}</Show>
      </div>
    </div>
  );
}
