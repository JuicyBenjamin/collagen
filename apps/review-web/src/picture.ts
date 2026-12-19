import { NO_TITLE, type Decision, type DesignSpot, type Fork, type Link } from "./data";

// What a review built, as the Diagram tab draws it and review-progress
// reads it: the canvas spots its task's decisions point at, each with the
// code that belongs to it; a logged decision's code with no spot, as that
// decision; every other linked file as itself — and a line wherever code in
// one uses code in another, from the import links the server read. Pure, so
// collagen gives its agent the picture the page draws. A spot on a ticket
// the reader may not see is no spot here: its decision stands as a decision.

/** A file and the lines of it a decision changed: none when it names the whole file. */
export interface CodeSpan {
  readonly file: string;
  readonly lines: ReadonlyArray<{ readonly from: number; readonly to: number }>;
}

/** A decision or a fork in the road, by its id in the review and what it is called. */
export interface Named {
  readonly id: string;
  readonly title: string;
}

export type PictureNode =
  | { readonly kind: "spot"; readonly id: string; readonly spot: DesignSpot; readonly decisions: ReadonlyArray<Named>; readonly code: ReadonlyArray<CodeSpan> }
  | { readonly kind: "decision"; readonly id: string; readonly decision: Named; readonly code: ReadonlyArray<CodeSpan> }
  | { readonly kind: "file"; readonly id: string; readonly file: string };

/** Code in one node using code in another: `from` uses `to`, through these links. */
export interface PictureLine {
  readonly from: string;
  readonly to: string;
  readonly links: ReadonlyArray<Link>;
}

export interface Picture {
  /** the spots first, in the decisions' order, then decisions, then files by path */
  readonly nodes: ReadonlyArray<PictureNode>;
  readonly lines: ReadonlyArray<PictureLine>;
}

/** The code a review's pointers ("file", "file:12", "file:12-20") name, among the diff's code files. */
const codeOf = (where: ReadonlyArray<string>, files: ReadonlySet<string>): ReadonlyArray<CodeSpan> => {
  const spans = new Map<string, Array<{ from: number; to: number }>>();
  for (const pointer of where) {
    const match = /^(.*?):(\d+)(?:[-–](\d+))?$/.exec(pointer);
    const file = match ? match[1]! : pointer;
    if (!files.has(file)) continue;
    const lines = spans.get(file) ?? [];
    if (match) lines.push({ from: Number(match[2]), to: Number(match[3] ?? match[2]) });
    spans.set(file, lines);
  }
  return [...spans].map(([file, lines]) => ({ file, lines }));
};

/** Spans of the same files put together, each file once, its lines in order. */
const together = (spans: ReadonlyArray<CodeSpan>): ReadonlyArray<CodeSpan> => {
  const byFile = new Map<string, Array<{ from: number; to: number }>>();
  for (const span of spans) byFile.set(span.file, [...(byFile.get(span.file) ?? []), ...span.lines]);
  return [...byFile].map(([file, lines]) => ({ file, lines: lines.sort((a, b) => a.from - b.from || a.to - b.to) }));
};

/** The picture of a review: `links` between its code files, its decisions
 *  and forks with their spots, and `files`, the code files of its diff. */
export const pictureOf = (links: ReadonlyArray<Link>, decisions: ReadonlyArray<Decision>, forks: ReadonlyArray<Fork>, files: ReadonlySet<string>): Picture => {
  const points = [
    ...decisions.map((decision) => ({ named: { id: decision.id, title: decision.title ?? NO_TITLE }, where: decision.where, design: decision.design, logged: decision.logged })),
    ...forks.map((fork) => ({ named: { id: fork.id, title: fork.chose }, where: [fork.at], design: fork.design, logged: fork.logged })),
  ];
  const spots = new Map<string, { spot: DesignSpot; decisions: Array<Named>; code: Array<CodeSpan> }>();
  const told: Array<PictureNode> = [];
  for (const point of points) {
    const code = codeOf(point.where, files);
    if (point.design && !point.design.hidden) {
      const id = `spot:${point.design.path}#${point.design.handle}`;
      const spot = spots.get(id) ?? { spot: point.design, decisions: [], code: [] };
      spot.decisions.push(point.named);
      spot.code.push(...code);
      spots.set(id, spot);
    } else if (point.logged !== undefined && code.length > 0) told.push({ kind: "decision", id: `decision:${point.named.id}`, decision: point.named, code });
  }
  const grouped: ReadonlyArray<PictureNode> = [...[...spots].map(([id, spot]) => ({ kind: "spot" as const, id, spot: spot.spot, decisions: spot.decisions, code: together(spot.code) })), ...told];
  // each file in the nodes that hold its code; a linked file no node holds is a node of its own
  const owners = new Map<string, Array<string>>();
  for (const node of grouped) if (node.kind !== "file") for (const span of node.code) owners.set(span.file, [...(owners.get(span.file) ?? []), node.id]);
  const alone = [...new Set(links.flatMap((link) => [link.from, link.to]))].filter((file) => !owners.has(file)).sort();
  for (const file of alone) owners.set(file, [`file:${file}`]);
  const lines = new Map<string, { from: string; to: string; links: Array<Link> }>();
  for (const link of links)
    for (const from of owners.get(link.from) ?? [])
      for (const to of owners.get(link.to) ?? []) {
        if (from === to) continue;
        const key = `${from}\n${to}`;
        const line = lines.get(key) ?? { from, to, links: [] };
        line.links.push(link);
        lines.set(key, line);
      }
  return { nodes: [...grouped, ...alone.map((file) => ({ kind: "file" as const, id: `file:${file}`, file }))], lines: [...lines.values()] };
};
