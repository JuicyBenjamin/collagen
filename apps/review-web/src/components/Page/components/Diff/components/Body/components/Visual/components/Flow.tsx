import { createSignal, For, onCleanup, Show } from "solid-js";
import type { VisualPart } from "~/data";
import { placeFlow, type FlowPlacement } from "~/flowPlace";

type FlowData = Extract<VisualPart, { kind: "flow" }>;

/** A flow: its states, left to right from where it starts (top down where
 *  the room is too narrow), the moves between
 *  them with what takes each, and the states it ends in marked as success
 *  or failure. Each state and each move's words are drawn, measured, then
 *  placed by a layered drawing (placeFlow). */
export function Flow(props: { flow: FlowData }) {
  // the way through: the fewest moves from the start to a success, drawn as one line
  const way = (): ReadonlyArray<string> => {
    const start = props.flow.states[0]?.id;
    if (start === undefined) return [];
    const success = new Set(props.flow.states.filter((state) => state.ends === "success").map((state) => state.id));
    const came = new Map<string, string | null>([[start, null]]);
    const queue = [start];
    for (let at = queue.shift(); at !== undefined; at = queue.shift()) {
      if (success.has(at)) {
        const path: Array<string> = [];
        for (let step: string | null | undefined = at; step != null; step = came.get(step)) path.unshift(step);
        return path;
      }
      for (const move of props.flow.moves)
        if (move.from === at && !came.has(move.to)) {
          came.set(move.to, at);
          queue.push(move.to);
        }
    }
    return [];
  };
  const [placed, setPlaced] = createSignal<FlowPlacement | null>(null);
  let host: HTMLDivElement | undefined;
  let asked = "";
  const measure = async () => {
    if (!host) return;
    const gap = Number.parseFloat(getComputedStyle(host).columnGap) || 24;
    const sizeOf = (element: HTMLElement | null) => (element ? { width: element.offsetWidth, height: element.offsetHeight } : undefined);
    const states = new Map(props.flow.states.map((state) => [state.id, sizeOf(host!.querySelector<HTMLElement>(`[data-state="${CSS.escape(state.id)}"]`)) ?? { width: 0, height: 0 }]));
    const labels = props.flow.moves.map((move, index) => {
      const size = sizeOf(host!.querySelector<HTMLElement>(`[data-move="${index}"]`));
      return size && move.on ? { ...size, text: move.on } : undefined;
    });
    const room = host.parentElement?.clientWidth ?? 0;
    const question = JSON.stringify([gap, room, [...states], labels]);
    if (question === asked) return;
    asked = question;
    const place = (down: boolean) => placeFlow(props.flow.states.map((state) => state.id), props.flow.moves, (id) => states.get(id)!, (index) => labels[index], gap, way(), down);
    // left to right where it fits, else top down
    const across = await place(false);
    const done = across.width > room ? await place(true) : across;
    if (question === asked) setPlaced(done);
  };
  const watch = (element: HTMLDivElement) => {
    host = element;
    const observer = new ResizeObserver(() => void measure());
    observer.observe(element);
    if (element.parentElement) observer.observe(element.parentElement);
    for (const each of element.querySelectorAll("[data-state], [data-move]")) observer.observe(each);
    onCleanup(() => observer.disconnect());
  };
  const shape = (points: ReadonlyArray<readonly [number, number]>) => points.map(([across, down], at) => `${at === 0 ? "M" : "L"}${across} ${down}`).join(" ");
  const at = (spot: { readonly x: number; readonly y: number } | undefined) => (spot ? { transform: `translate(${spot.x}px, ${spot.y}px)` } : {});
  return (
    <div class="visual-flow">
      <div class="visual-flow-stage" ref={watch} style={placed() ? { width: `${placed()!.width}px`, height: `${placed()!.height}px` } : {}}>
        <svg class="visual-flow-lines" width={placed()?.width ?? 0} height={placed()?.height ?? 0} aria-hidden="true">
          <defs>
            <marker id="visual-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
              <path d="M0 0L8 4L0 8z" />
            </marker>
          </defs>
          <For each={placed()?.moves ?? []}>{(move) => <path d={shape(move.points)} marker-end="url(#visual-arrow)" />}</For>
        </svg>
        <For each={props.flow.states}>
          {(state, index) => (
            <div
              class={["visual-state", { start: index() === 0, success: state.ends === "success", failure: state.ends === "failure", placed: placed() !== null }]}
              data-state={state.id}
              style={at(placed()?.states.get(state.id))}
            >
              {state.label}
            </div>
          )}
        </For>
        <For each={props.flow.moves}>
          {(move, index) => (
            <Show when={move.on}>
              {(on) => (
                <span class={["visual-move", { placed: placed() !== null }]} data-move={index()} style={at(placed()?.moves[index()]?.label)}>
                  {on()}
                </span>
              )}
            </Show>
          )}
        </For>
      </div>
    </div>
  );
}
