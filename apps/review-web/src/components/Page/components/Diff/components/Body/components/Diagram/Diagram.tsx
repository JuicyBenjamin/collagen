import { createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js";
import { ToggleGroup } from "@ui-sdk/solid/toggle";
import { layoutOf, type Picture, type Route } from "~/picture";
import { Beside } from "./components/Beside";
import { Box } from "./components/Box";
import { Shelf } from "./components/Shelf";

/** What the review built: one box per decision or fork in the road with
 *  code in it, in columns, each box right of the boxes whose code it uses,
 *  a line from each of those to it in a lane of its own, ending in an
 *  arrowhead. One box is picked — at first the one with the most lines —
 *  its lines lit, and beside the diagram what it is, its code and what it
 *  uses and what uses it. The files no decision names are folded under it. */
export function Diagram(props: { picture: Picture }) {
  const layout = createMemo(() => layoutOf(props.picture));
  const boxes = createMemo(() => new Map(props.picture.boxes.map((box) => [box.id, box])));
  const spotted = () => props.picture.boxes.some((box) => box.spot !== undefined);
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
    for (const line of props.picture.lines) for (const end of [line.from, line.to]) lines.set(end, (lines.get(end) ?? 0) + 1);
    return props.picture.boxes.reduce<string | null>((best, box) => (best === null || (lines.get(box.id) ?? 0) > (lines.get(best) ?? 0) ? box.id : best), null);
  });
  const [picked, setPicked] = createSignal<string | null>(null);
  // what the reader picked while the picture still has it, else the first
  const chosen = () => {
    const id = picked();
    return id !== null && boxes().has(id) ? id : first();
  };

  // the lines, from where the slots stand: measured again whenever the diagram's size moves
  const [paths, setPaths] = createSignal<{ readonly width: number; readonly height: number; readonly shapes: ReadonlyArray<{ readonly route: Route; readonly shape: string }> }>({ width: 0, height: 0, shapes: [] });
  const watch = (graph: HTMLDivElement) => {
    const measure = () => {
      const box = graph.getBoundingClientRect();
      const at = new Map([...graph.querySelectorAll<HTMLElement>("[data-slot]")].map((slot) => [slot.dataset.slot!, slot.getBoundingClientRect()]));
      const shapes = layout().routes.flatMap((route) => {
        const rects = route.via.map((id) => at.get(id));
        if (rects.some((rect) => rect === undefined)) return [];
        const [start, ...rest] = rects as ReadonlyArray<DOMRect>;
        let shape = `M${start!.right - box.left} ${start!.top + start!.height / 2 - box.top}`;
        let leaving = start!;
        rest.forEach((next, step) => {
          // down the gap's lane, then across into the next slot: through a pass, to the box's edge
          const { lane, of } = route.lanes[step]!;
          const across = leaving.right + ((lane + 1) * (next.left - leaving.right)) / (of + 1) - box.left;
          const down = next.top + next.height / 2 - box.top;
          shape += ` H${across} V${down} H${(step === rest.length - 1 ? next.left : next.right) - box.left}`;
          leaving = next;
        });
        return [{ route, shape }];
      });
      setPaths({ width: box.width, height: box.height, shapes });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(graph);
    onCleanup(() => observer.disconnect());
  };
  const lit = (route: Route) => route.line.from === chosen() || route.line.to === chosen();

  return (
    <div class="code-diagram">
      <div class="diagram-layout">
        <div class="diagram-main">
          <p class="diagram-note">{`${props.picture.boxes.length} ${props.picture.boxes.length === 1 ? "decision" : "decisions"}, ${held()} ${held() === 1 ? "file" : "files"}`}</p>
          <div class="diagram-graph" ref={watch}>
            {/* under the boxes, drawn first: every line faint, the picked box's lit over them */}
            <svg class="diagram-lines" width={paths().width} height={paths().height} aria-hidden="true">
              <defs>
                <marker id="diagram-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                  <path d="M0 0 L8 4 L0 8 z" />
                </marker>
                <marker id="diagram-arrow-lit" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
                  <path class="lit" d="M0 0 L8 4 L0 8 z" />
                </marker>
              </defs>
              <For each={paths().shapes.filter((path) => !lit(path.route))}>{(path) => <path d={path.shape} marker-end="url(#diagram-arrow)" />}</For>
              <For each={paths().shapes.filter((path) => lit(path.route))}>{(path) => <path class="lit" d={path.shape} marker-end="url(#diagram-arrow-lit)" />}</For>
            </svg>
            <ToggleGroup class={["diagram-columns", { spotted: spotted() }]} aria-label="What was built" value={chosen() === null ? [] : [chosen()!]} onValueChange={([id]) => id !== undefined && setPicked(id)}>
              <For each={layout().columns}>
                {(column) => (
                  <div class="diagram-column">
                    <For each={column}>
                      {(slot) => (
                        <Switch>
                          <Match when={slot.kind === "box" ? boxes().get(slot.id) : undefined}>{(box) => <Box box={box()} spotted={spotted()} chosen={box().id === chosen()} onPick={() => setPicked(box().id)} />}</Match>
                          <Match when={slot.kind === "pass"}>
                            <span class="diagram-pass" data-slot={slot.id} />
                          </Match>
                        </Switch>
                      )}
                    </For>
                  </div>
                )}
              </For>
            </ToggleGroup>
          </div>
          <Shelf loose={props.picture.loose} />
        </div>
        {/* after the diagram, so on a narrow page it sticks over it at the window's foot */}
        <Show when={chosen() === null ? undefined : boxes().get(chosen()!)}>{(box) => <Beside box={box()} lines={props.picture.lines} boxes={boxes()} label={label()} onPick={setPicked} />}</Show>
      </div>
    </div>
  );
}
