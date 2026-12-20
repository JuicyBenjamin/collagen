import type { CommentSpot, Decision, DiffLine, DiffSide, Fork, Hunk, Unit } from "~/data";

// The Timeline's order and places: every decision and fork
// of a review, one point each down a line in the order made, and where on the code a
// reader's fork of it sits — as a comment does, on its lines. Pure: the
// timeline draws what this says.

/** One point down the line: a decision, or a fork. */
export type Point = { readonly kind: "decision"; readonly id: string; readonly decision: Decision } | { readonly kind: "fork"; readonly id: string; readonly fork: Fork };

/** A pointer's file and lines, as a review writes them: `file`, `file:12` or `file:12-20`. */
const pointed = (pointer: string): { readonly file: string; readonly line?: number } => {
  const match = /^(.+?):(\d+)(?:-\d+)?$/.exec(pointer);
  return match ? { file: match[1]!, line: Number(match[2]) } : { file: pointer };
};

/** The points in the order they were made, when each says when; else in
 *  the review's order: each decision, then the forks in a file it points at
 *  — each after the first such decision — and last, the forks no decision
 *  shares a file with. */
export const pointsOf = (decisions: ReadonlyArray<Decision>, forks: ReadonlyArray<Fork>): ReadonlyArray<Point> => {
  const all: ReadonlyArray<Point> = [...decisions.map((decision) => ({ kind: "decision" as const, id: decision.id, decision })), ...forks.map((fork) => ({ kind: "fork" as const, id: fork.id, fork }))];
  const madeOf = (point: Point) => (point.kind === "decision" ? point.decision.made : point.fork.made);
  if (all.length > 0 && all.every((point) => madeOf(point) !== undefined)) return [...all].sort((one, other) => madeOf(one)! - madeOf(other)!);
  const placed = new Set<string>();
  const points: Array<Point> = [];
  for (const decision of decisions) {
    points.push({ kind: "decision", id: decision.id, decision });
    const files = new Set(decision.where.map((pointer) => pointed(pointer).file));
    for (const fork of forks) {
      if (placed.has(fork.id) || !files.has(pointed(fork.at).file)) continue;
      placed.add(fork.id);
      points.push({ kind: "fork", id: fork.id, fork });
    }
  }
  for (const fork of forks) if (!placed.has(fork.id)) points.push({ kind: "fork", id: fork.id, fork });
  return points;
};

/** A row of a change as a comment names it: its line on the side it is on. */
const lineOf = (row: DiffLine): { readonly line: number; readonly side: DiffSide } =>
  row.kind === "-" ? { line: row.old!, side: "LEFT" } : { line: row.new!, side: "RIGHT" };

/** Where a reader's fork of a point sits on the code: a decision's on the
 *  first lines it is marked beside, a fork's on its line — else
 *  on a file of theirs the diff changes; null when the diff has none (a
 *  point outside the diff cannot be forked on its code). */
export const spotOf = (point: Point, units: ReadonlyArray<Unit>, hunks: ReadonlyMap<string, Hunk>): CommentSpot | null => {
  const changed = (file: string) => [...hunks.values()].some((hunk) => hunk.file === file);
  if (point.kind === "decision") {
    const mark = units.flatMap((unit) => unit.marks).find((candidate) => candidate.decision === point.id);
    const hunk = mark ? hunks.get(mark.hunk) : undefined;
    if (mark && hunk) {
      const end = lineOf(hunk.lines[mark.to]!);
      if (mark.from === mark.to) return { file: hunk.file, ...end };
      const start = lineOf(hunk.lines[mark.from]!);
      return { file: hunk.file, ...end, startLine: start.line, startSide: start.side };
    }
    const file = point.decision.where.map((pointer) => pointed(pointer).file).find(changed);
    return file === undefined ? null : { subject: "file", file };
  }
  const at = pointed(point.fork.at);
  const row = [...hunks.values()].filter((hunk) => hunk.file === at.file).flatMap((hunk) => hunk.lines).find((line) => line.kind !== "-" && line.new === at.line);
  if (row) return { file: at.file, ...lineOf(row) };
  return changed(at.file) ? { subject: "file", file: at.file } : null;
};
