import { NO_TITLE, type Decision, type DesignSpot, type Fork, type Link } from "./data";

// What a review built, as the Diagram tab draws it and review-progress reads
// it: one box per decision or fork in the road with code in the diff — its
// canvas spot on top when it has one — laid out in columns, each box one
// column right of the boxes whose code its code uses, and a line from each
// of those to it. The code files no box holds are not drawn: they are listed
// by folder, folded. Pure, so collagen gives its agent the picture the page
// draws. A spot on a ticket the reader may not see is no spot here.

/** A file and the lines of it a decision changed: none when it names the whole file. */
export interface CodeSpan {
  readonly file: string;
  readonly lines: ReadonlyArray<{ readonly from: number; readonly to: number }>;
}

/** A decision, or a fork in the road, as a box: what it is called, what was done, its spot and its code. */
export interface PictureBox {
  /** its id in the review */
  readonly id: string;
  readonly kind: "decision" | "road";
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
  /** in the review's order: its decisions, then its forks in the road */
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
 *  road it took. */
export const pictureOf = (links: ReadonlyArray<Link>, decisions: ReadonlyArray<Decision>, forks: ReadonlyArray<Fork>, files: ReadonlySet<string>): Picture => {
  const visible = (spot: Decision["design"]) => (spot && !spot.hidden ? { spot } : {});
  const boxes: ReadonlyArray<PictureBox> = [
    ...decisions.map((decision) => ({ id: decision.id, kind: "decision" as const, title: decision.title ?? NO_TITLE, what: decision.what, ...visible(decision.design), code: codeOf(decision.where, files) })),
    ...forks.map((fork) => ({ id: fork.id, kind: "road" as const, title: fork.title ?? fork.chose, what: fork.chose, ...visible(fork.design), code: codeOf([fork.at], files) })),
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

/** A place in a column: a box, or a line passing a column it skips. */
export type Slot = { readonly kind: "box"; readonly id: string } | { readonly kind: "pass"; readonly id: string };

/** A line as drawn: from the box it leaves to the box it reaches, through
 *  the slots of the columns it passes, and in each gap between columns the
 *  lane it runs down — one lane per slot a line leaves from, so a bar is
 *  never shared by two boxes. */
export interface Route {
  readonly line: PictureLine;
  /** slot ids, the box it leaves first, the box it reaches last */
  readonly via: ReadonlyArray<string>;
  /** for each gap it crosses, in order: its lane, and how many lanes that gap has */
  readonly lanes: ReadonlyArray<{ readonly lane: number; readonly of: number }>;
}

export interface Layout {
  /** left to right; each column top to bottom */
  readonly columns: ReadonlyArray<ReadonlyArray<Slot>>;
  readonly routes: ReadonlyArray<Route>;
}

/** Where a picture's boxes stand: a box one column right of the furthest
 *  right of the boxes it uses (in a loop, the way back counts nothing), the
 *  first column in the review's order, each next one by where what it uses
 *  stands. A line runs from the box used to the box using it; one that
 *  skips columns passes each under its boxes, through a slot of its own. A
 *  line that runs back (the boxes use each other) is left out of the drawing. */
export const layoutOf = (picture: Picture): Layout => {
  const uses = new Map<string, Array<string>>();
  for (const line of picture.lines) uses.set(line.from, [...(uses.get(line.from) ?? []), line.to]);
  const column = new Map<string, number>();
  const visiting = new Set<string>();
  const columnOf = (id: string): number => {
    const known = column.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return -1;
    visiting.add(id);
    const own = Math.max(-1, ...(uses.get(id) ?? []).map(columnOf)) + 1;
    visiting.delete(id);
    column.set(id, own);
    return own;
  };
  for (const box of picture.boxes) columnOf(box.id);
  // the lines drawn: used on the left, user on the right
  const drawn = picture.lines.filter((line) => column.get(line.to)! < column.get(line.from)!);
  const count = Math.max(0, ...picture.boxes.map((box) => column.get(box.id)! + 1));
  // each column's slots, each with the slots it comes from in the column before
  const slots: Array<Array<{ slot: Slot; after: Array<string> }>> = Array.from({ length: count }, () => []);
  for (const box of picture.boxes) slots[column.get(box.id)!]!.push({ slot: { kind: "box", id: box.id }, after: [] });
  const paths = drawn.map((line) => {
    const start = column.get(line.to)!;
    const end = column.get(line.from)!;
    const via = [line.to];
    for (let between = start + 1; between < end; between++) {
      const id = `pass:${line.to}>${line.from}@${between}`;
      slots[between]!.push({ slot: { kind: "pass", id }, after: [via.at(-1)!] });
      via.push(id);
    }
    slots[end]!.find((entry) => entry.slot.id === line.from)!.after.push(via.at(-1)!);
    via.push(line.from);
    return { line, via, start };
  });
  // the first column as the review has it; each next by the mean place of what it comes from
  const place = new Map<string, number>();
  const columns = slots.map((entries, index) => {
    const order = new Map(entries.map((entry, at) => [entry.slot.id, at]));
    const mean = (entry: { after: Array<string> }) => (entry.after.length === 0 ? Number.POSITIVE_INFINITY : entry.after.reduce((sum, id) => sum + place.get(id)!, 0) / entry.after.length);
    const byMean = (one: (typeof entries)[number], other: (typeof entries)[number]) => mean(one) - mean(other) || order.get(one.slot.id)! - order.get(other.slot.id)!;
    // the boxes, then the lines passing under them: a box's place is never taken by a line
    const boxes = entries.filter((entry) => entry.slot.kind === "box");
    const passes = entries.filter((entry) => entry.slot.kind === "pass").sort(byMean);
    const sorted = [...(index === 0 ? boxes : [...boxes].sort(byMean)), ...passes];
    sorted.forEach((entry, at) => place.set(entry.slot.id, at));
    return sorted.map((entry) => entry.slot);
  });
  // in each gap, a lane for each slot a line leaves from, the highest slot's first
  const leaving = new Map<number, Array<string>>();
  for (const path of paths)
    path.via.slice(0, -1).forEach((id, step) => {
      const gap = path.start + step;
      const ids = leaving.get(gap) ?? [];
      if (!ids.includes(id)) ids.push(id);
      leaving.set(gap, ids);
    });
  for (const ids of leaving.values()) ids.sort((a, b) => place.get(a)! - place.get(b)!);
  const routes = paths.map((path) => ({
    line: path.line,
    via: path.via,
    lanes: path.via.slice(0, -1).map((id, step) => {
      const ids = leaving.get(path.start + step)!;
      return { lane: ids.indexOf(id), of: ids.length };
    }),
  }));
  return { columns, routes };
};
