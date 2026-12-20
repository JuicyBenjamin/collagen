import { NO_TITLE, type Decision, type DesignSpot, type Fork, type Link } from "./data";

// What a review built, as the Diagram tab draws it and review-progress reads
// it: one box per decision or fork with code in the diff — its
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

/** A place in a column: a box, or the lines to one box passing a column they skip. */
export type Slot = { readonly kind: "box"; readonly id: string } | { readonly kind: "pass"; readonly id: string };

/** A line as drawn: from the box it leaves to the box it reaches, through
 *  the slots of the columns it passes, and in each gap between columns the
 *  lane it runs down. A lane is the slot a line goes to: lines to one box
 *  join in one lane and enter it as one, and no two boxes share a lane. */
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
  /** a box touching most of the others, drawn with no lines: the boxes it touches */
  readonly hubs: ReadonlyMap<string, ReadonlyArray<string>>;
  /** the boxes no drawn line reaches, in the review's order: side by side under the columns, not stacked in the first */
  readonly alone: ReadonlyArray<string>;
}

/** Where a picture's boxes stand and how its lines run. A box stands one
 *  column right of the furthest right of the boxes it uses (in a loop, the
 *  way back counts nothing; a line that runs back is not drawn), the first
 *  column in the review's order, each next one by where what it uses stands.
 *  Fewer lines: a line another path implies (A uses B uses C: not A to C)
 *  is not drawn, and a box touching most others is a hub, drawn with none.
 *  A box no drawn line reaches stands apart, under the columns.
 *  Lines to one box join: through the columns they skip in one slot under
 *  the boxes, down the gaps in one lane, into the box once. */
export const layoutOf = (picture: Picture): Layout => {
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
  const uses = new Map<string, Array<string>>();
  for (const line of lines) uses.set(line.from, [...(uses.get(line.from) ?? []), line.to]);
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
  // the lines drawn: used on the left, user on the right, none another path implies
  const forward = lines.filter((line) => column.get(line.to)! < column.get(line.from)!);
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
  const joined = new Set(drawn.flatMap((line) => [line.from, line.to]));
  const placed = picture.boxes.filter((box) => joined.has(box.id));
  const count = Math.max(0, ...placed.map((box) => column.get(box.id)! + 1));
  // each column's slots, each with the slots it comes from in the column before
  const slots: Array<Array<{ slot: Slot; after: Array<string> }>> = Array.from({ length: count }, () => []);
  for (const box of placed) slots[column.get(box.id)!]!.push({ slot: { kind: "box", id: box.id }, after: [] });
  const comes = (at: number, id: string, from: string) => {
    let entry = slots[at]!.find((each) => each.slot.id === id);
    if (!entry) {
      entry = { slot: { kind: "pass", id }, after: [] };
      slots[at]!.push(entry);
    }
    if (!entry.after.includes(from)) entry.after.push(from);
  };
  const paths = drawn.map((line) => {
    const start = column.get(line.to)!;
    const end = column.get(line.from)!;
    const via = [line.to];
    // the lines to one box pass a column in one slot
    for (let between = start + 1; between < end; between++) {
      const id = `pass:${line.from}@${between}`;
      comes(between, id, via.at(-1)!);
      via.push(id);
    }
    comes(end, line.from, via.at(-1)!);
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
  // in each gap, a lane for each slot lines go to: the one whose lines climb or fall furthest leftmost, so fewer lines cross it
  const reaching = new Map<number, Map<string, Set<string>>>();
  for (const path of paths)
    path.via.slice(1).forEach((id, step) => {
      const gap = reaching.get(path.start + step) ?? new Map<string, Set<string>>();
      gap.set(id, (gap.get(id) ?? new Set()).add(path.via[step]!));
      reaching.set(path.start + step, gap);
    });
  const lanes = new Map<number, Array<string>>();
  for (const [gap, ends] of reaching) {
    const reach = (id: string) => Math.abs(place.get(id)! - [...ends.get(id)!].reduce((sum, from) => sum + place.get(from)!, 0) / ends.get(id)!.size);
    lanes.set(gap, [...ends.keys()].sort((one, other) => reach(other) - reach(one) || place.get(one)! - place.get(other)!));
  }
  const routes = paths.map((path) => ({
    line: path.line,
    via: path.via,
    lanes: path.via.slice(1).map((id, step) => {
      const ids = lanes.get(path.start + step)!;
      return { lane: ids.indexOf(id), of: ids.length };
    }),
  }));
  return { columns, routes, hubs, alone: picture.boxes.filter((box) => !joined.has(box.id)).map((box) => box.id) };
};
