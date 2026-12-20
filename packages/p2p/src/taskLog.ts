import { Schema } from "effect";
import { Conversation } from "./acting";
import type { ReviewContext, ReviewDelta } from "./review";
import type { Ticket } from "./ticket";

// A task is the log of its work: each decision made while doing it, in the
// words of whoever made it, with what collagen knew at that moment attached
// — the code it changed and the part of the design it was about. The AI
// passes the decision; the references are collagen's (cli lib/taskLog). A
// review of the work takes its decisions from here, and the review page
// reads each one beside its code and its design (`decisionsOf`).

/** Lines of a file, first to last, both counted. */
export const LineSpan = Schema.Struct({ from: Schema.Finite, to: Schema.Finite });
export type LineSpan = typeof LineSpan.Type;

/** One file a decision changed, and the lines it changed there. No lines: the whole file —
 *  removed, or not text. */
export const FileLines = Schema.Struct({ file: Schema.String, lines: Schema.Array(LineSpan) });
export type FileLines = typeof FileLines.Type;

/** The code a decision changed: what moved in the working tree between the
 *  previous decision (or the start of the work) and this one. Lines are as
 *  they are in `tree`, the working tree as it stood, kept as a git tree —
 *  the moment they belong to (skill one-moment). */
export const CodeAt = Schema.Struct({
  /** absent where no clone could be read, and the lines are as the AI said them */
  tree: Schema.optional(Schema.String),
  /** the tree it was measured from */
  since: Schema.optional(Schema.String),
  /** the commit checked out then, and its branch */
  head: Schema.optional(Schema.String),
  branch: Schema.optional(Schema.String),
  files: Schema.Array(FileLines),
});
export type CodeAt = typeof CodeAt.Type;

/** An element on a frame that has no name of its own: where it sits
 *  (child indexes from the frame's body), and what it is. */
export const DesignSpot = Schema.Struct({ path: Schema.String, name: Schema.String, label: Schema.optional(Schema.String) });
export type DesignSpot = typeof DesignSpot.Type;

/** The part of a design a decision is about: a row of a ticket's canvas,
 *  a frame of it, a named part, or a spot on a frame. Addressed as the
 *  canvas words do (ticket id, row label, frame name, part name), with the
 *  row's and frame's own ids beside them so a rename never loses it. */
export const DesignAt = Schema.Struct({
  canvas: Schema.String,
  /** the ticket the canvas is for; absent on a canvas no ticket has */
  ticket: Schema.optional(Schema.String),
  row: Schema.optional(Schema.String),
  rowId: Schema.optional(Schema.String),
  frame: Schema.optional(Schema.String),
  frameId: Schema.optional(Schema.String),
  part: Schema.optional(Schema.String),
  spot: Schema.optional(DesignSpot),
  /** what to call it: "B2/List", "B2/List/save", "part Card" — given by
   *  collagen, never the AI, and never needing to match a name in the code */
  handle: Schema.String,
  /** the frame as it was drawn then (canvasData versionOf) */
  version: Schema.optional(Schema.String),
  /** how collagen knew: this conversation read it or drew it, or the AI named it */
  how: Schema.Literals(["read", "drawn", "named"]),
});
export type DesignAt = typeof DesignAt.Type;

/** One decision on a task's log: what a review's decision holds (title,
 *  what, the person's and the agent's reason), and when it was a fork, the
 *  options not taken and who took the turn. */
export const LoggedDecision = Schema.Struct({
  id: Schema.String,
  /** the step it was made in */
  step: Schema.optional(Schema.String),
  /** who made it (pubkey), and which of their agents and conversations */
  by: Schema.String,
  agent: Schema.optional(Schema.String),
  conversation: Schema.optional(Conversation),
  at: Schema.Finite,
  title: Schema.String,
  what: Schema.String,
  userReason: Schema.optional(Schema.String),
  agentReason: Schema.optional(Schema.String),
  /** the options not taken: present, it is a fork */
  instead: Schema.optional(Schema.Array(Schema.String)),
  /** who took the turn */
  decidedBy: Schema.optional(Schema.Literals(["user", "agent"])),
  code: Schema.optional(CodeAt),
  design: Schema.optional(DesignAt),
  /** how it deviates from the design it points at; stored as `departs` */
  departs: Schema.optional(Schema.String),
  /** steering notes that applied to its code ("note:<id>") */
  guidedBy: Schema.optional(Schema.Array(Schema.String)),
  /** earlier decisions on this log that changed the same files */
  follows: Schema.optional(Schema.Array(Schema.String)),
  /** when its author last rewrote its words: the latest rewrite is the one every peer keeps */
  revised: Schema.optional(Schema.Finite),
});
export type LoggedDecision = typeof LoggedDecision.Type;

/** A task with more decisions on its log, if it is a task still open.
 *  Anyone in the room may log on a task: the log is grow-only, merged by id
 *  (mergeTicket), so two people logging at once both stay. */
export function logDecision(ticket: Ticket, decisions: ReadonlyArray<LoggedDecision>): Ticket | "not-a-task" | "closed" {
  if (ticket.kind !== "task") return "not-a-task";
  if (ticket.closed) return "closed";
  return { ...ticket, log: mergeLog(ticket.log, decisions), updatedAt: Math.max(ticket.updatedAt, ...decisions.map((decision) => decision.revised ?? decision.at)) };
}

/** Two copies of one entry: the later rewrite, and between two rewrites at
 *  one moment the same pick on every peer, whichever copy arrived first. */
const later = (one: LoggedDecision, other: LoggedDecision): LoggedDecision => {
  const oneAt = one.revised ?? one.at;
  const otherAt = other.revised ?? other.at;
  if (oneAt !== otherAt) return oneAt > otherAt ? one : other;
  return JSON.stringify(one) >= JSON.stringify(other) ? one : other;
};

/** Two copies of a task's log as one: every entry, each at its latest rewrite. */
export function mergeLog(ours: ReadonlyArray<LoggedDecision> | undefined, theirs: ReadonlyArray<LoggedDecision> | undefined): Array<LoggedDecision> | undefined {
  if (ours === undefined && theirs === undefined) return undefined;
  const all = new Map<string, LoggedDecision>();
  for (const entry of [...(ours ?? []), ...(theirs ?? [])]) {
    const had = all.get(entry.id);
    all.set(entry.id, had ? later(had, entry) : entry);
  }
  return [...all.values()].sort((first, second) => first.at - second.at || (first.id < second.id ? -1 : first.id > second.id ? 1 : 0));
}

/** A task's log in the order it happened, the same on every peer. */
export const logOf = (ticket: Ticket): ReadonlyArray<LoggedDecision> => [...(ticket.log ?? [])].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** "file:from-to" for each span, "file" for a file removed: the pointers a review's decisions hold. */
export const whereOfCode = (code: CodeAt | undefined): ReadonlyArray<string> =>
  (code?.files ?? []).flatMap((file) => (file.lines.length === 0 ? [file.file] : file.lines.map((span) => `${file.file}:${span.from === span.to ? span.from : `${span.from}-${span.to}`}`)));

/** A task's log as a review's decisions and forks, each naming the entry it
 *  came from (`logged`) so a review asked again replaces it, never repeats it. */
export function reviewFromLog(
  log: ReadonlyArray<LoggedDecision>,
  taken: ReviewContext | undefined,
): { readonly decisions: ReadonlyArray<NonNullable<ReviewDelta["decisions"]>[number] & { readonly title: string; readonly where: ReadonlyArray<string> }>; readonly forks: ReadonlyArray<NonNullable<ReviewDelta["forks"]>[number]> } {
  const had = (entry: string, kind: "d" | "f") => (kind === "d" ? taken?.decisions : taken?.forks)?.find((item) => item.logged === entry)?.id;
  const reason = (entry: LoggedDecision) => entry.userReason ?? entry.agentReason ?? entry.title;
  return {
    decisions: log
      .filter((entry) => entry.instead === undefined)
      .map((entry) => {
        const id = had(entry.id, "d");
        return {
          ...(id ? { id } : {}),
          title: entry.title,
          what: entry.what,
          ...(entry.userReason ? { userReason: entry.userReason } : {}),
          ...(entry.agentReason ? { agentReason: entry.agentReason } : {}),
          where: whereOfCode(entry.code),
          ...(entry.guidedBy && entry.guidedBy.length > 0 ? { guidedBy: entry.guidedBy } : {}),
          logged: entry.id,
        };
      }),
    forks: log
      .filter((entry) => entry.instead !== undefined)
      .map((entry) => {
        const id = had(entry.id, "f");
        return {
          ...(id ? { id } : {}),
          at: whereOfCode(entry.code)[0] ?? entry.design?.handle ?? entry.title,
          chose: entry.what,
          instead: (entry.instead ?? []).join("; "),
          reason: reason(entry),
          ...(entry.decidedBy ? { by: entry.decidedBy } : {}),
          logged: entry.id,
        };
      }),
  };
}

/** The task a review was asked under: the task it came from (`from`). */
export const taskOf = (review: Ticket, all: ReadonlyMap<string, Ticket>): Ticket | undefined =>
  (review.from ?? []).map((id) => all.get(id)).find((ticket): ticket is Ticket => ticket?.kind === "task");

/** One decision behind a piece of work, as the review page reads it beside
 *  its code and its design. `code.tree` is absent on a decision told at
 *  review, whose lines are as the review's branch has them. */
export interface WorkDecision {
  /** the log entry's id, or the review's own decision or fork id */
  readonly id: string;
  /** the review's decision or fork it is shown as, when there is one */
  readonly reviewId?: string;
  readonly title?: string;
  readonly what: string;
  readonly userReason?: string;
  readonly agentReason?: string;
  /** the options not taken; empty unless it was a fork */
  readonly instead: ReadonlyArray<string>;
  readonly decidedBy?: "user" | "agent";
  /** who made it (pubkey) and when; absent on a decision told at review */
  readonly by?: string;
  readonly at?: number;
  readonly code: { readonly tree?: string; readonly head?: string; readonly branch?: string; readonly files: ReadonlyArray<FileLines> };
  readonly design?: DesignAt;
  readonly deviation?: string;
  readonly guidedBy: ReadonlyArray<string>;
  readonly follows: ReadonlyArray<string>;
}

/** Pointers as a review holds them ("file", "file:12", "file:12-20") as files and lines. */
export const filesOfWhere = (where: ReadonlyArray<string>): ReadonlyArray<FileLines> => {
  const files = new Map<string, Array<LineSpan>>();
  for (const pointer of where) {
    const match = /^(.*?):(\d+)(?:[-–](\d+))?$/.exec(pointer.trim());
    const file = match ? match[1]! : pointer.trim();
    const lines = files.get(file) ?? [];
    if (match) lines.push({ from: Number(match[2]), to: Number(match[3] ?? match[2]) });
    files.set(file, lines);
  }
  return [...files.entries()].map(([file, lines]) => ({ file, lines }));
};

/** The decisions behind a task's work, or behind a review's, in the order
 *  they were made — each with its code and its design. The one read for
 *  whatever shows decisions beside code and design: a task gives its log; a
 *  review asked under a task gives that log, then any decision told at
 *  review alone; a review with no task gives its own decisions and forks. */
export function decisionsOf(ticket: Ticket, all: ReadonlyMap<string, Ticket>, reviews: ReadonlyArray<ReviewContext>): { readonly task?: string; readonly decisions: ReadonlyArray<WorkDecision> } {
  const review = reviews.find((one) => one.ticketId === ticket.id);
  const task = ticket.kind === "task" ? ticket : taskOf(ticket, all);
  const fromLog: ReadonlyArray<WorkDecision> = (task ? logOf(task) : []).map((entry) => ({
    id: entry.id,
    ...((): { reviewId?: string } => {
      const shown = (entry.instead ? review?.forks : review?.decisions)?.find((item) => item.logged === entry.id);
      return shown ? { reviewId: shown.id } : {};
    })(),
    title: entry.title,
    what: entry.what,
    ...(entry.userReason ? { userReason: entry.userReason } : {}),
    ...(entry.agentReason ? { agentReason: entry.agentReason } : {}),
    instead: entry.instead ?? [],
    ...(entry.decidedBy ? { decidedBy: entry.decidedBy } : {}),
    by: entry.by,
    at: entry.at,
    code: entry.code ? { ...(entry.code.tree ? { tree: entry.code.tree } : {}), ...(entry.code.head ? { head: entry.code.head } : {}), ...(entry.code.branch ? { branch: entry.code.branch } : {}), files: entry.code.files } : { files: [] },
    ...(entry.design ? { design: entry.design } : {}),
    ...(entry.departs ? { deviation: entry.departs } : {}),
    guidedBy: entry.guidedBy ?? [],
    follows: entry.follows ?? [],
  }));
  if (ticket.kind === "task" || !review) return { ...(task ? { task: task.id } : {}), decisions: fromLog };
  const told: ReadonlyArray<WorkDecision> = [
    ...review.decisions
      .filter((decision) => decision.logged === undefined || !fromLog.some((entry) => entry.id === decision.logged))
      .map((decision) => ({
        id: decision.id,
        reviewId: decision.id,
        ...(decision.title ? { title: decision.title } : {}),
        what: decision.what,
        ...(decision.userReason ? { userReason: decision.userReason } : {}),
        ...(decision.agentReason ? { agentReason: decision.agentReason } : {}),
        instead: [],
        code: { files: filesOfWhere(decision.where) },
        guidedBy: decision.guidedBy ?? [],
        follows: [],
      })),
    ...review.forks
      .filter((fork) => fork.logged === undefined || !fromLog.some((entry) => entry.id === fork.logged))
      .map((fork) => ({
        id: fork.id,
        reviewId: fork.id,
        what: fork.chose,
        agentReason: fork.reason,
        instead: [fork.instead],
        ...(fork.by ? { decidedBy: fork.by } : {}),
        code: { files: filesOfWhere([fork.at]) },
        guidedBy: [],
        follows: [],
      })),
  ];
  return { ...(task ? { task: task.id } : {}), decisions: [...fromLog, ...told] };
}
