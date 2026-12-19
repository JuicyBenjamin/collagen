import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";
import type { Link } from "~/data";
import { Connections } from "./components/Connections";

/** How the code's files connect: each file in a row below the files it
 *  uses, the building blocks on top, and a line from each file to every
 *  file that uses it. One file is chosen — at first the one most used —
 *  its lines lit, and beside the diagram what it uses and what uses it,
 *  each a step to that code. A file that links to none is counted, not drawn. */
export function Diagram(props: { links: ReadonlyArray<Link>; files: number }) {
  const drawn = createMemo(() => [...new Set(props.links.flatMap((link) => [link.from, link.to]))].sort());
  // a file's row: one below the lowest of the files it uses; in a cycle, the way back counts nothing
  const rows = createMemo(() => {
    const uses = new Map<string, Array<string>>();
    for (const link of props.links) uses.set(link.from, [...(uses.get(link.from) ?? []), link.to]);
    const row = new Map<string, number>();
    const visiting = new Set<string>();
    const rowOf = (file: string): number => {
      const known = row.get(file);
      if (known !== undefined) return known;
      if (visiting.has(file)) return 0;
      visiting.add(file);
      const own = Math.max(-1, ...(uses.get(file) ?? []).map(rowOf)) + 1;
      visiting.delete(file);
      row.set(file, own);
      return own;
    };
    const out: Array<Array<string>> = [];
    for (const file of drawn()) (out[rowOf(file)] ??= []).push(file);
    return out.filter((files) => files !== undefined);
  });
  // a file by its name, and its folder too where another drawn file has the same name
  const label = createMemo(() => {
    const name = (file: string) => file.slice(file.lastIndexOf("/") + 1);
    const count = new Map<string, number>();
    for (const file of drawn()) count.set(name(file), (count.get(name(file)) ?? 0) + 1);
    return (file: string) => ((count.get(name(file)) ?? 0) > 1 ? file.split("/").slice(-2).join("/") : name(file));
  });
  const mostUsed = createMemo(() => {
    const users = new Map<string, number>();
    for (const link of props.links) users.set(link.to, (users.get(link.to) ?? 0) + 1);
    return [...users].sort(([a, one], [b, other]) => other - one || a.localeCompare(b))[0]?.[0] ?? null;
  });
  const [picked, setPicked] = createSignal<string | null>(null);
  // what the reader picked while the diagram still has it, else the file most used
  const chosen = () => {
    const file = picked();
    return file !== null && drawn().includes(file) ? file : mostUsed();
  };
  const linked = createMemo(() => new Set(props.links.flatMap((link) => (link.from === chosen() ? [link.to] : link.to === chosen() ? [link.from] : []))));

  // the lines, from where the nodes stand: measured again whenever the diagram's size moves
  const [lines, setLines] = createSignal<{ readonly width: number; readonly height: number; readonly paths: ReadonlyArray<{ readonly link: Link; readonly shape: string }> }>({ width: 0, height: 0, paths: [] });
  const watch = (graph: HTMLDivElement) => {
    const measure = () => {
      const box = graph.getBoundingClientRect();
      const at = new Map([...graph.querySelectorAll<HTMLElement>("[data-node]")].map((node) => [node.dataset.node!, node.getBoundingClientRect()]));
      const paths = props.links.flatMap((link) => {
        const from = at.get(link.to);
        const to = at.get(link.from);
        if (!from || !to) return [];
        // from under the file that defines to over the file that uses
        const startX = from.left + from.width / 2 - box.left;
        const startY = from.bottom - box.top;
        const endX = to.left + to.width / 2 - box.left;
        const endY = to.top - box.top;
        const bend = Math.max(Math.abs(endY - startY) / 2, to.height);
        return [{ link, shape: `M${startX} ${startY} C${startX} ${startY + bend} ${endX} ${endY - bend} ${endX} ${endY}` }];
      });
      setLines({ width: box.width, height: box.height, paths });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(graph);
    onCleanup(() => observer.disconnect());
  };
  const lit = (link: Link) => link.from === chosen() || link.to === chosen();

  return (
    <div class="code-diagram">
      <div class="diagram-layout">
      <div class="diagram-main">
        <p class="diagram-note">
          {`Each file sits below the files it uses.${props.files > drawn().length ? ` ${props.files - drawn().length} link to none.` : ""}`}
        </p>
        <div class="diagram-graph" ref={watch}>
          {/* under the files, drawn first: every line faint, the chosen file's lit over them */}
          <svg class="diagram-lines" width={lines().width} height={lines().height} aria-hidden="true">
            <For each={lines().paths.filter((path) => !lit(path.link))}>{(path) => <path d={path.shape} />}</For>
            <For each={lines().paths.filter((path) => lit(path.link))}>{(path) => <path class="lit" d={path.shape} />}</For>
          </svg>
          <ToggleGroup class="diagram-rows" aria-label="Files" value={chosen() === null ? [] : [chosen()!]} onValueChange={([file]) => file !== undefined && setPicked(file)}>
            <For each={rows()}>
              {(row) => (
                <div class="diagram-row">
                  <For each={row}>
                    {(file) => (
                      <Toggle value={file} data-node={file} title={file} class={["btn", "btn-sm", file === chosen() ? "btn-soft btn-primary" : linked().has(file) ? "btn-outline btn-primary" : "btn-ghost"]}>
                        {label()(file)}
                      </Toggle>
                    )}
                  </For>
                </div>
              )}
            </For>
          </ToggleGroup>
        </div>
      </div>
      {/* after the diagram, so on a narrow page it sticks over it at the window's foot */}
      <Show when={chosen()}>{(file) => <Connections file={file()} links={props.links} label={label()} />}</Show>
      </div>
    </div>
  );
}
