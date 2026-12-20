import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { ToggleGroup } from "@ui-sdk/solid/toggle";
import type { Picture, PictureLine } from "~/picture";
import { Connections } from "./components/Connections";
import { Node } from "./components/Node";

/** What the review built: each node in a row below the nodes it uses, the
 *  building blocks on top, and a line from each to every node that uses it.
 *  A node is a canvas spot its decisions point at, drawn, with the files
 *  that build it; a logged decision's code with no spot; or a file. One node
 *  is chosen — at first the first spot, else the file most used — its lines
 *  lit, and beside the diagram what it is, what it uses and what uses it,
 *  each a step to that code. A file that links to none is counted, not drawn. */
export function Diagram(props: { picture: Picture; files: number }) {
  const nodes = createMemo(() => new Map(props.picture.nodes.map((node) => [node.id, node])));
  // a node's row: one below the lowest of the nodes it uses; in a cycle, the way back counts nothing
  const rows = createMemo(() => {
    const uses = new Map<string, Array<string>>();
    for (const line of props.picture.lines) uses.set(line.from, [...(uses.get(line.from) ?? []), line.to]);
    const row = new Map<string, number>();
    const visiting = new Set<string>();
    const rowOf = (id: string): number => {
      const known = row.get(id);
      if (known !== undefined) return known;
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const own = Math.max(-1, ...(uses.get(id) ?? []).map(rowOf)) + 1;
      visiting.delete(id);
      row.set(id, own);
      return own;
    };
    const out: Array<Array<string>> = [];
    for (const node of props.picture.nodes) (out[rowOf(node.id)] ??= []).push(node.id);
    return out.filter((ids) => ids !== undefined);
  });
  // the files the picture names: drawn alone, or building a node
  const named = createMemo(() => [...new Set(props.picture.nodes.flatMap((node) => (node.kind === "file" ? [node.file] : node.code.map((span) => span.file))))]);
  // a file by its name, and its folder too where another named file has the same name
  const label = createMemo(() => {
    const name = (file: string) => file.slice(file.lastIndexOf("/") + 1);
    const count = new Map<string, number>();
    for (const file of named()) count.set(name(file), (count.get(name(file)) ?? 0) + 1);
    return (file: string) => ((count.get(name(file)) ?? 0) > 1 ? file.split("/").slice(-2).join("/") : name(file));
  });
  // a node as the reader knows it: a file by its label, a spot by its handle, a decision by its title
  const name = (id: string) => {
    const node = nodes().get(id);
    return !node ? id : node.kind === "file" ? label()(node.file) : node.kind === "spot" ? node.spot.handle : node.decision.title;
  };
  const first = createMemo(() => {
    const spot = props.picture.nodes.find((node) => node.kind === "spot");
    if (spot) return spot.id;
    const users = new Map<string, number>();
    for (const line of props.picture.lines) users.set(line.to, (users.get(line.to) ?? 0) + line.links.length);
    return [...users].sort(([a, one], [b, other]) => other - one || a.localeCompare(b))[0]?.[0] ?? props.picture.nodes[0]?.id ?? null;
  });
  const [picked, setPicked] = createSignal<string | null>(null);
  // what the reader picked while the picture still has it, else the first
  const chosen = () => {
    const id = picked();
    return id !== null && nodes().has(id) ? id : first();
  };
  const linked = createMemo(() => new Set(props.picture.lines.flatMap((line) => (line.from === chosen() ? [line.to] : line.to === chosen() ? [line.from] : []))));
  const onlyFiles = () => props.picture.nodes.every((node) => node.kind === "file");

  // the lines, from where the nodes stand: measured again whenever the diagram's size moves
  const [lines, setLines] = createSignal<{ readonly width: number; readonly height: number; readonly paths: ReadonlyArray<{ readonly line: PictureLine; readonly shape: string }> }>({ width: 0, height: 0, paths: [] });
  const watch = (graph: HTMLDivElement) => {
    const measure = () => {
      const box = graph.getBoundingClientRect();
      const at = new Map([...graph.querySelectorAll<HTMLElement>("[data-node]")].map((node) => [node.dataset.node!, node.getBoundingClientRect()]));
      const paths = props.picture.lines.flatMap((line) => {
        const from = at.get(line.to);
        const to = at.get(line.from);
        if (!from || !to) return [];
        // from under the node that defines to over the node that uses
        const startX = from.left + from.width / 2 - box.left;
        const startY = from.bottom - box.top;
        const endX = to.left + to.width / 2 - box.left;
        const endY = to.top - box.top;
        const bend = Math.max(Math.abs(endY - startY) / 2, Math.min(to.height, from.height));
        return [{ line, shape: `M${startX} ${startY} C${startX} ${startY + bend} ${endX} ${endY - bend} ${endX} ${endY}` }];
      });
      setLines({ width: box.width, height: box.height, paths });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(graph);
    onCleanup(() => observer.disconnect());
  };
  const lit = (line: PictureLine) => line.from === chosen() || line.to === chosen();
  const unlinked = () => props.files - named().length;

  return (
    <div class="code-diagram">
      <div class="diagram-layout">
      <div class="diagram-main">
        <p class="diagram-note">
          {`${onlyFiles() ? "Each file sits below the files it uses." : "Each sits below what it uses."}${unlinked() > 0 ? ` ${unlinked()} link to none.` : ""}`}
        </p>
        <div class="diagram-graph" ref={watch}>
          {/* under the nodes, drawn first: every line faint, the chosen node's lit over them */}
          <svg class="diagram-lines" width={lines().width} height={lines().height} aria-hidden="true">
            <For each={lines().paths.filter((path) => !lit(path.line))}>{(path) => <path d={path.shape} />}</For>
            <For each={lines().paths.filter((path) => lit(path.line))}>{(path) => <path class="lit" d={path.shape} />}</For>
          </svg>
          <ToggleGroup class="diagram-rows" aria-label="What was built" value={chosen() === null ? [] : [chosen()!]} onValueChange={([id]) => id !== undefined && setPicked(id)}>
            <For each={rows()}>
              {(row) => (
                <div class="diagram-row">
                  <For each={row}>
                    {(id) => (
                      <Show when={nodes().get(id)}>
                        {(node) => <Node node={node()} chosen={id === chosen()} linked={linked().has(id)} label={label()} onPick={() => setPicked(id)} />}
                      </Show>
                    )}
                  </For>
                </div>
              )}
            </For>
          </ToggleGroup>
        </div>
      </div>
      {/* after the diagram, so on a narrow page it sticks over it at the window's foot */}
      <Show when={chosen() === null ? null : nodes().get(chosen()!)}>{(node) => <Connections node={node()} picture={props.picture} label={label()} name={name} />}</Show>
      </div>
    </div>
  );
}
