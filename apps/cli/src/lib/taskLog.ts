import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { Effect } from "effect";
import type { CodeAt, DesignAt, FileLines, LineSpan, LoggedDecision, OpenTask } from "@collagen/p2p";
import type { CanvasPart, Frame, FrameMeasure, Row } from "@collagen/review-web/canvasData";
import { versionOf } from "@collagen/review-web/canvasData";
import { measuredElement, rowOrFrame } from "@collagen/review-web/canvasDraw";
import { branchOf } from "./gitInfo";
import { run } from "./gitRun";

// What collagen attaches to a decision on a task's log, so the AI never
// passes references: the code that changed since the previous decision, read
// from git as two moments, and the part of a design the conversation last
// read or drew. Pure reading — nothing here moves a branch, the index or a
// file of the person's: a moment is the working tree written as a git tree
// through an index of its own.

/** The working tree now, as a git tree, with the commit and branch it sits on. */
export interface Moment {
  readonly tree: string;
  readonly head?: string;
  readonly branch?: string;
}

/** The working tree of the clone at `path` as a git tree: tracked and new
 *  files alike, ignored ones left out. Written through a copy of the index,
 *  so the person's own index and files are untouched. Null when it is not a
 *  clone. */
/** The tree of the commit checked out: the start of work that began before it was logged. */
export const headTreeOf = (path: string): Effect.Effect<string | undefined> =>
  run("git", ["rev-parse", "--verify", "--quiet", "HEAD^{tree}"], path, 5_000).pipe(Effect.map((out) => out?.trim() || undefined));

export const momentOf = (path: string): Effect.Effect<Moment | null> =>
  Effect.gen(function* () {
    const indexPath = (yield* run("git", ["rev-parse", "--git-path", "index"], path, 5_000))?.trim();
    if (!indexPath) return null;
    const scratch = mkdtempSync(join(tmpdir(), "collagen-moment-"));
    try {
      const index = join(scratch, "index");
      const real = isAbsolute(indexPath) ? indexPath : join(path, indexPath);
      // a copy of the index keeps git's record of what it has read: only what changed is read again
      if (existsSync(real)) copyFileSync(real, index);
      const env = { GIT_INDEX_FILE: index };
      if ((yield* run("git", ["add", "-A"], path, 60_000, env)) === null) return null;
      const tree = (yield* run("git", ["write-tree"], path, 30_000, env))?.trim();
      if (!tree) return null;
      const head = (yield* run("git", ["rev-parse", "--verify", "--quiet", "HEAD"], path, 5_000))?.trim();
      const branch = branchOf(path);
      return { tree, ...(head ? { head } : {}), ...(branch ? { branch } : {}) };
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });

/** What `git diff -U0` says changed, as the lines each file has after it.
 *  A hunk that only removes points at the line after the gap; a file that
 *  has no lines after (removed, or not text) has none. */
export const changedLines = (diff: string): ReadonlyArray<FileLines> => {
  const files: Array<{ file: string; lines: Array<LineSpan> }> = [];
  let current: { file: string; lines: Array<LineSpan> } | undefined;
  let removedFile: string | undefined;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) {
      current = undefined;
      removedFile = /^diff --git a\/(.*) b\/(.*)$/.exec(line)?.[1];
      continue;
    }
    if (line.startsWith("+++ ")) {
      const file = line === "+++ /dev/null" ? removedFile : line.replace(/^\+\+\+ b\//, "");
      if (!file) continue;
      current = { file, lines: [] };
      files.push(current);
      continue;
    }
    if (line.startsWith("Binary files ")) {
      const file = /^Binary files (?:a\/.*|\/dev\/null) and (?:b\/(.*)|\/dev\/null) differ$/.exec(line)?.[1] ?? removedFile;
      if (file) files.push({ file, lines: [] });
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk || !current) continue;
    const start = Number(hunk[1]);
    const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
    // a removed file's hunks say +0,0: it has no lines after
    if (count === 0 && start === 0) continue;
    current.lines.push(count === 0 ? { from: start + 1, to: start + 1 } : { from: start, to: start + count - 1 });
  }
  return files;
};

/** The code changed between two moments of the clone at `path`, or none. */
export const codeBetween = (path: string, since: string, now: Moment): Effect.Effect<CodeAt | undefined> =>
  Effect.gen(function* () {
    if (since === now.tree) return undefined;
    const diff = yield* run("git", ["diff", "-U0", "--no-color", "--no-renames", "--no-ext-diff", since, now.tree], path, 60_000);
    const files = diff ? changedLines(diff) : [];
    if (files.length === 0) return undefined;
    return { tree: now.tree, since, ...(now.head ? { head: now.head } : {}), ...(now.branch ? { branch: now.branch } : {}), files };
  });

/** How many lines a change touches, and in how many files. */
export const sizeOf = (code: CodeAt | undefined): { readonly files: number; readonly lines: number } => ({
  files: code?.files.length ?? 0,
  lines: (code?.files ?? []).reduce((sum, file) => sum + Math.max(1, file.lines.reduce((count, span) => count + span.to - span.from + 1, 0)), 0),
});

/** When the code moved enough since the last decision that one is due. */
export const DUE = { files: 4, lines: 80 } as const;

/** Whether a decision is due for this much changed code. */
export const isDue = (code: CodeAt | undefined): boolean => {
  const size = sizeOf(code);
  return size.files >= DUE.files || size.lines >= DUE.lines;
};

/** A canvas as the design references need it. */
export interface CanvasRead {
  readonly id: string;
  readonly ticket?: string;
  readonly rows: ReadonlyArray<Row>;
  readonly frames: ReadonlyArray<Frame>;
  readonly parts: ReadonlyArray<CanvasPart>;
  readonly measureOf: (frameId: string) => FrameMeasure | undefined;
}

/** A word for a spot, from what it shows: "save" for a button reading "Save". */
const spotWord = (label: string | undefined, name: string): string =>
  (label ?? name)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24) || name;

/** The design reference for a row, a frame of it, or a spot on that frame. */
export const designOfRow = (canvas: CanvasRead, row: Row, frame: Frame | undefined, how: DesignAt["how"], spot?: { readonly path: string; readonly name: string; readonly label?: string }): DesignAt => ({
  canvas: canvas.id,
  ...(canvas.ticket ? { ticket: canvas.ticket } : {}),
  row: row.label,
  rowId: row.id,
  ...(frame ? { frame: frame.name, frameId: frame.id, version: versionOf(frame, canvas.parts) } : {}),
  ...(spot ? { spot: { path: spot.path, name: spot.name, ...(spot.label ? { label: spot.label } : {}) } } : {}),
  handle: [row.label, ...(frame ? [frame.name] : []), ...(spot ? [spotWord(spot.label, spot.name)] : [])].join("/"),
  how,
});

/** The design reference for a part the canvas's frames share. */
export const designOfPart = (canvas: CanvasRead, part: CanvasPart, how: DesignAt["how"]): DesignAt => ({
  canvas: canvas.id,
  ...(canvas.ticket ? { ticket: canvas.ticket } : {}),
  part: part.name,
  handle: `part ${part.name}`,
  how,
});

/** A design an AI names to correct the one collagen attached: "B2", "B2/List",
 *  "B2/List/<an element on it, as get-canvas lists it>" or "part <name>".
 *  The spot on a frame needs no name of its own: collagen gives it one. */
export const designNamed = (canvas: CanvasRead, named: string): DesignAt | string => {
  const said = named.trim();
  const part = /^part\s+(.+)$/i.exec(said);
  if (part) {
    const found = canvas.parts.find((each) => each.name.trim().toLowerCase() === part[1]!.trim().toLowerCase());
    return found ? designOfPart(canvas, found, "named") : `no part "${part[1]}" — it has ${canvas.parts.map((each) => each.name).join(", ") || "none"}`;
  }
  const [label, frameName, ...rest] = said.split("/");
  const spot = rest.join("/").trim();
  const found = rowOrFrame(frameName ? `${label}/${frameName}` : (label ?? ""), canvas.rows, canvas.frames);
  if (typeof found === "string") return found;
  if (!spot) return designOfRow(canvas, found.row, found.frame, "named");
  const measure = found.frame ? canvas.measureOf(found.frame.id) : undefined;
  const element = measure ? measuredElement(measure, spot) : undefined;
  if (!element) return `nothing on ${found.row.label}/${found.frame?.name ?? ""} is "${spot}"${measure ? "" : " (the frame is not measured yet: open-canvas shows it)"}`;
  return designOfRow(canvas, found.row, found.frame, "named", element);
};

/** The decisions on a log that changed a file this one changes: what it builds on. */
export const followed = (log: ReadonlyArray<LoggedDecision>, code: CodeAt | undefined): ReadonlyArray<string> => {
  const files = new Set((code?.files ?? []).map((file) => file.file));
  return files.size === 0 ? [] : log.filter((entry) => (entry.code?.files ?? []).some((file) => files.has(file.file))).map((entry) => entry.id);
};

/** The files a code reference names. */
export const filesOf = (code: CodeAt | undefined): ReadonlyArray<string> => (code?.files ?? []).map((file) => file.file);

/** An open task, its baseline moved to `moment`. */
export const movedTo = (task: OpenTask, moment: Moment | null): OpenTask => (moment ? { ...task, tree: moment.tree } : task);
