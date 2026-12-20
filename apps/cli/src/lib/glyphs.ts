import type { TicketKind } from "@collagen/p2p";

/** The marks the lists use, in one place, so the same thing never means two
 *  things on two screens. A glyph says what a person DID — not whether the
 *  app is pleased about it: a review asking for changes is a complete,
 *  successful review, and `✓` would be a lie about it.
 *
 *  There is deliberately NO glyph for "asked, nothing yet". A bare name says
 *  that, and a dot said it worse: it read as a spacer between names rather
 *  than a state of its own.
 *
 *  Whoever adds a state here adds it to `MARK_HELP`, which the compiler
 *  insists on, or the reader is left guessing at a symbol — and to `LEGEND`
 *  only if it is a verdict, and the row still fits. */
export type Mark =
  /** on the ROW, not on a person: this ticket is yours to act on now */
  | "yours"
  /** settled their step; on a review, read it and asked for nothing */
  | "approved"
  /** read it and asked for changes — a failed review step */
  | "changes"
  /** a step of theirs failed (a task, not a review) */
  | "failed"
  /** said something about it, settled nothing */
  | "spoke";

export const GLYPH: Record<Mark, string> = {
  yours: "▸",
  approved: "✓",
  changes: "↻",
  failed: "✕",
  spoke: "…",
};

/** Marks about ORDER, not people (a ticket's `after`): the row follows the
 *  one above it in its group, or still waits on one that is not answered.
 *  Nobody is nudged about a waiting row; only its author sees it, but a review, which every reader sees. */
export const STACK = { follows: "↳", waits: "⧗" } as const;

export const STACK_HELP: Record<keyof typeof STACK, string> = {
  follows: "under the ticket it is read after (after) or grew out of (from), a level per step",
  waits: "waiting on a ticket not yet answered: nobody is nudged about it until then",
};

/** A review that is one branch in a stack of branches, each built on the
 *  one below: not ticket order (↳), so a mark of its own, with its place
 *  and the stack's size ("⧉ 2 of 4"). */
export const BRANCH_STACK = "⧉";

export const BRANCH_STACK_HELP = "a review whose branch is one in a stack, each built on the one below: its place from the bottom, of how many the room's reviews make (its page adds the host's pull requests)";

/** How a closed ticket ended, on its dim row: the row's dimness says it is
 *  over, the mark says how. */
export const ENDED = { done: "✓", dropped: "⊗" } as const;

export const ENDED_HELP: Record<keyof typeof ENDED, string> = {
  done: "on a dim row: closed as done",
  dropped: "on a dim row: dropped",
};

/** An epic's row: a crown — a folder of work above the tickets in it. */
export const EPIC_MARK = "♛";

export const EPIC_HELP = "an epic: its tickets are listed under it, on a tree, each with its kind's glyph (ticket kinds, above) and its project — space folds them away (a ▸ on it means one of them is yours now)";

/** A ticket's kind, on every row of the list: under a kind heading the
 *  reader learns what each means, and inside an epic — which has no headings
 *  — the glyph says it. Each hints at its kind: a question, an idea, a list of
 *  steps, a flag raised, a diff, a box to tick. An epic's is its crown. Each is one
 *  column in every terminal: not ☰, which Unicode 16 made two wide — the
 *  rest of a plan's row slid a column right. */
export const KIND_GLYPH: Record<Exclude<TicketKind, "epic">, string> = {
  investigation: "?",
  proposal: "✦",
  plan: "≡",
  bug: "⚑",
  review: "±",
  task: "☐",
};

/** For the hint line: the verdicts, the marks a reader cannot guess. It
 *  shares one row with the section's own keys, so it holds only what fits
 *  whole at 120 columns — a legend that gets truncated teaches nobody
 *  anything. The rest guess well, and `?` spells every one out: `▸` sits by
 *  `you`, `…` is someone talking, `↳` is drawn on a tree, `⧗` is waiting —
 *  and a name with no mark has said nothing yet. */
export const LEGEND = `${GLYPH.approved} no changes · ${GLYPH.changes} changes asked · ${GLYPH.failed} failed`;

/** What the mark means in a full sentence — the ? panel's line for it. */
export const MARK_HELP: Record<Mark, string> = {
  yours: "on the row, not a person: this ticket is yours to act on now",
  changes: "someone read it and asked for changes",
  failed: "a step of someone's failed",
  approved: "someone settled their step — on a review, read it and asked for nothing",
  spoke: "someone said something about it, and settled nothing",
};

/** The marks in the order a reader meets them on a row. */
export const MARK_ORDER: ReadonlyArray<Mark> = ["yours", "changes", "failed", "approved", "spoke"];

/** What the mark means in words — for anything an agent reads. */
export const MARK_WORDS: Record<Mark, string> = {
  yours: "yours to act on now",
  approved: "no changes asked",
  changes: "changes asked",
  failed: "failed",
  spoke: "said something",
};
