import { NO_TITLE, type Decision, type DesignSpot, type Fork, type Link } from "./data";

// What a review built, as the Diagram tab draws it and review-progress reads
// it: one box per decision or fork with code in the diff — its
// canvas spot on top when it has one — in layers, each box right of the
// boxes whose code its code uses, and a line from each of those to it. The code files no box holds are not drawn: they are listed
// by folder, folded. Pure, so collagen gives its agent the picture the page
// draws. A spot on a ticket the reader may not see is no spot here.

/** A file and the lines of it a decision changed: none when it names the whole file. */
export interface CodeSpan {
  readonly file: string;
  readonly lines: ReadonlyArray<{ readonly from: number; readonly to: number }>;
}

/** A decision, or a fork, as a box: what it is called, what was done, its spot and its code. */
export interface PictureBox {
  /** its id in the review */
  readonly id: string;
  readonly kind: "decision" | "fork";
  readonly title: string;
  readonly what: string;
  readonly spot?: DesignSpot;
  readonly code: ReadonlyArray<CodeSpan>;
}

/** Code in one box using code in another: `from` uses `to`, through these links. */
export interface PictureLine {
  readonly from: string;
  readonly to: string;
  readonly links: ReadonlyArray<Link>;
}

/** Code files no box holds, under their folder. */
export interface LooseFolder {
  readonly folder: string;
  readonly files: ReadonlyArray<string>;
}

export interface Picture {
  /** in the review's order: its decisions, then its forks */
  readonly boxes: ReadonlyArray<PictureBox>;
  readonly lines: ReadonlyArray<PictureLine>;
  /** the most files first */
  readonly loose: ReadonlyArray<LooseFolder>;
}

/** The code a review's pointers ("file", "file:12", "file:12-20") name, among the diff's code files, each file once. */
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
  return [...spans].map(([file, lines]) => ({ file, lines: lines.sort((a, b) => a.from - b.from || a.to - b.to) }));
};

/** The folder a file sits in, or "" at the top. */
const folderOf = (file: string) => file.slice(0, Math.max(0, file.lastIndexOf("/")));

/** The picture of a review: `links` between its code files, its decisions
 *  and forks with their spots, and `files`, the code files of its diff. A
 *  fork is called by its title where its task's log gave one, else by the
 *  option it took. */
export const pictureOf = (links: ReadonlyArray<Link>, decisions: ReadonlyArray<Decision>, forks: ReadonlyArray<Fork>, files: ReadonlySet<string>): Picture => {
  const visible = (spot: Decision["design"]) => (spot && !spot.hidden ? { spot } : {});
  const boxes: ReadonlyArray<PictureBox> = [
    ...decisions.map((decision) => ({ id: decision.id, kind: "decision" as const, title: decision.title ?? NO_TITLE, what: decision.what, ...visible(decision.design), code: codeOf(decision.where, files) })),
    ...forks.map((fork) => ({ id: fork.id, kind: "fork" as const, title: fork.title ?? fork.chose, what: fork.chose, ...visible(fork.design), code: codeOf([fork.at], files) })),
  ].filter((box) => box.code.length > 0);
  // each file in the boxes that hold its code
  const owners = new Map<string, Array<string>>();
  for (const box of boxes) for (const span of box.code) owners.set(span.file, [...(owners.get(span.file) ?? []), box.id]);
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
  const folders = new Map<string, Array<string>>();
  for (const file of [...files].filter((candidate) => !owners.has(candidate)).sort()) folders.set(folderOf(file), [...(folders.get(folderOf(file)) ?? []), file]);
  const loose = [...folders].map(([folder, held]) => ({ folder, files: held })).sort((a, b) => b.files.length - a.files.length || a.folder.localeCompare(b.folder));
  return { boxes, lines: [...lines.values()], loose };
};

/** Which lines a picture draws. A line runs from the box used to the box
 *  using it; in a loop the way back is not drawn. Fewer lines: one another
 *  path implies (A uses B uses C: not A to C) is not drawn, and a box
 *  touching most others is a hub, drawn with none. A box no drawn line
 *  reaches stands apart. The page and review-progress both read this. */
export interface Graph {
  /** the lines drawn, `from` the box using, `to` the box used */
  readonly lines: ReadonlyArray<PictureLine>;
  /** the boxes the lines join, in the review's order */
  readonly joined: ReadonlyArray<string>;
  /** a box touching most of the others, drawn with no lines: the boxes it touches */
  readonly hubs: ReadonlyMap<string, ReadonlyArray<string>>;
  /** the boxes no drawn line reaches, in the review's order */
  readonly alone: ReadonlyArray<string>;
}

export const graphOf = (picture: Picture): Graph => {
  // a hub: the boxes touching most others, the most touching first, each counted without the hubs before it
  const touches = new Map<string, Set<string>>();
  for (const line of picture.lines)
    for (const [one, other] of [[line.from, line.to], [line.to, line.from]] as const) touches.set(one, (touches.get(one) ?? new Set()).add(other));
  const most = Math.max(5, Math.ceil((picture.boxes.length - 1) * 0.75));
  const hubs = new Map<string, ReadonlyArray<string>>();
  for (const box of [...picture.boxes].sort((one, other) => (touches.get(other.id)?.size ?? 0) - (touches.get(one.id)?.size ?? 0))) {
    const near = [...(touches.get(box.id) ?? [])].filter((id) => !hubs.has(id));
    if (near.length >= most) hubs.set(box.id, [...(touches.get(box.id) ?? [])]);
  }
  const lines = picture.lines.filter((line) => !hubs.has(line.from) && !hubs.has(line.to));
  // the way back in a loop: a box's depth is how long a chain of uses it heads, the way back counting nothing
  const uses = new Map<string, Array<string>>();
  for (const line of lines) uses.set(line.from, [...(uses.get(line.from) ?? []), line.to]);
  const depth = new Map<string, number>();
  const visiting = new Set<string>();
  const depthOf = (id: string): number => {
    const known = depth.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return -1;
    visiting.add(id);
    const own = Math.max(-1, ...(uses.get(id) ?? []).map(depthOf)) + 1;
    visiting.delete(id);
    depth.set(id, own);
    return own;
  };
  for (const box of picture.boxes) depthOf(box.id);
  const forward = lines.filter((line) => depth.get(line.to)! < depth.get(line.from)!);
  const ahead = new Map<string, Array<string>>();
  for (const line of forward) ahead.set(line.from, [...(ahead.get(line.from) ?? []), line.to]);
  const implied = (line: PictureLine) => {
    const seen = new Set<string>();
    const next = (ahead.get(line.from) ?? []).filter((id) => id !== line.to);
    while (next.length > 0) {
      const id = next.pop()!;
      if (id === line.to) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      next.push(...(ahead.get(id) ?? []));
    }
    return false;
  };
  const drawn = forward.filter((line) => !implied(line));
  const ends = new Set(drawn.flatMap((line) => [line.from, line.to]));
  return {
    lines: drawn,
    joined: picture.boxes.filter((box) => ends.has(box.id)).map((box) => box.id),
    hubs,
    alone: picture.boxes.filter((box) => !ends.has(box.id)).map((box) => box.id),
  };
};
