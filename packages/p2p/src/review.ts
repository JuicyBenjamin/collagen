import { Schema } from "effect";
import { Conversation } from "./acting";
import { ReviewMachine } from "./machine";
import { ReviewVisual } from "./visual";

// The decisions behind a change, as data. A code review normally shows only the
// output — the what — and the reviewer has to guess the reasons. A review
// ticket carries them: what was decided, how the person steered it, what the
// agent reasoned, and every fork where the work could have gone another way.
// It rides the room's log beside the ticket, so it is there whether or not
// its author is online, and it is READ ON DEMAND — the reviewer's agent pulls
// it when their person asks, never on its own.

/** One decision behind the change. `title` is its headline — a few words,
 *  what it is for — and `what` the line beneath it saying what was done.
 *  `userReason` is the half a diff can never show: what the person asked for,
 *  prefaced or ruled out, in their words where possible. `agentReason` is the
 *  agent's own reason for the shape it took. `where` points at the code it
 *  produced (file, or file:line). */
/** How sure an AI is of something it inferred rather than was told. */
export const Confidence = Schema.Literals(["high", "medium", "low"]);
export type Confidence = typeof Confidence.Type;

/** A review built from assumptions: its author did not file it in collagen,
 *  so no chat of theirs holds the decisions, and the reader's AI inferred them — they and the
 *  forks are its guesses, each with what it was inferred from. `author`: who
 *  wrote the code (their login on the host, or their name); `sources`: what
 *  the AI read to infer it. */
export const Assumed = Schema.Struct({
  author: Schema.String,
  sources: Schema.Array(Schema.String),
  /** who wrote the code, as identities no host owns: "<host id>:<login>"
   *  from the pull request, "git:<email>" from its commits — whoever shares
   *  one may take the review over */
  identities: Schema.optional(Schema.Array(Schema.String)),
});
export type Assumed = typeof Assumed.Type;

/** What the code's author made of a guess, once they took the review over:
 *  it was right, it was not and here is the real one, or it was just wrong. */
export const Verdict = Schema.Literals(["confirmed", "corrected", "wrong"]);
export type Verdict = typeof Verdict.Type;

/** A guess as the AI made it, kept beside the decision its author put in its place. */
export const Guess = Schema.Struct({
  what: Schema.String,
  reason: Schema.optional(Schema.String),
  basis: Schema.optional(Schema.String),
});
export type Guess = typeof Guess.Type;

/** A review built from assumptions that the code's author took over: whose
 *  AI guessed it, and when it became theirs. */
export const Claimed = Schema.Struct({
  guessedBy: Schema.String,
  guessedByName: Schema.String,
  at: Schema.Finite,
});
export type Claimed = typeof Claimed.Type;

export const ReviewDecision = Schema.Struct({
  /** Stable within the review ("d1", "d2" …) so a question can name it. */
  id: Schema.String,
  /** Every decision filed now has one; absent only on an old ticket's,
   *  which says so rather than pretending its line is a headline. */
  title: Schema.optional(Schema.String),
  what: Schema.String,
  userReason: Schema.optional(Schema.String),
  agentReason: Schema.optional(Schema.String),
  where: Schema.Array(Schema.String),
  /** The skills and agent instruction files (AGENTS.md, CLAUDE.md …) that
   *  told the agent to do it this way — so a reader sees the right ones were
   *  used, and a skill giving the wrong direction shows beside its code. */
  guidedBy: Schema.optional(Schema.Array(Schema.String)),
  /** On an assumed review (ReviewContext.assumed): what it was inferred
   *  from — the pull request's words, a linked ticket, a commit message, the
   *  shape of the code — so a reader can weigh the guess. */
  basis: Schema.optional(Schema.String),
  /** How sure the AI that inferred it is. */
  confidence: Schema.optional(Confidence),
  /** On a review its code's author took over: what they made of the guess
   *  (absent: not answered yet, still a guess). */
  verdict: Schema.optional(Verdict),
  /** The guess a correction replaced. */
  guess: Schema.optional(Guess),
  /** The decision on the work's task log it was taken from (taskLog.ts). */
  logged: Schema.optional(Schema.String),
});
export type ReviewDecision = typeof ReviewDecision.Type;

/** A fork: the work could have gone one way and went another.
 *  Not an essay — enough to judge whether the turn was right, plus a pointer
 *  to where the chosen option lives (file:line). */
export const ReviewFork = Schema.Struct({
  id: Schema.String,
  /** file:line of the code the choice produced. */
  at: Schema.String,
  chose: Schema.String,
  /** The option not taken. */
  instead: Schema.String,
  reason: Schema.String,
  /** Who settled it — the person, or the agent on its own. */
  by: Schema.optional(Schema.Literals(["user", "agent"])),
  /** On an assumed review: what the turn was inferred from. */
  basis: Schema.optional(Schema.String),
  confidence: Schema.optional(Confidence),
  verdict: Schema.optional(Verdict),
  /** The guessed turn a correction replaced, in one line. */
  guess: Schema.optional(Guess),
  /** The fork on the work's task log it was taken from (taskLog.ts). */
  logged: Schema.optional(Schema.String),
});
export type ReviewFork = typeof ReviewFork.Type;

/** A unit of the change: code that together achieves one thing — a
 *  component with its sub-components and its implementation; a service and
 *  its routes. The review page's sections are units, each piece of code
 *  shown once; tests are read apart, in a tab of their own. `title` is
 *  what it achieves ("Big exports finish"), never a file name; `what` is
 *  the line beneath it. `where` points at the
 *  code it holds, as a decision's does — a file, or file:line for one part of
 *  a file (one route of a big routes file). Named by the author's agent; what
 *  it leaves out is grouped by the decision that points at it. */
export const ReviewUnit = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  // optional as stored: units named before it existed still decode — a
  // required field would drop each such review whole, on every peer
  what: Schema.optional(Schema.String),
  where: Schema.Array(Schema.String),
  /** Set on a group of repeated uses: files that only apply another unit's
   *  change, each the same way (ten pages using a new component). The id of
   *  that unit. The page shows the group as one item, read and marked
   *  viewed together, and flags a file in it that differs from the rest. */
  usesOf: Schema.optional(Schema.String),
});
export type ReviewUnit = typeof ReviewUnit.Type;

/** Where the change can be seen running, as its author's agent knows it ran:
 *  a page it touches (localhost, a preview environment, a Storybook story).
 *  Never a credential: the record reaches every peer. */
export const ReviewShow = Schema.Struct({
  id: Schema.String,
  /** what it shows, a few words */
  title: Schema.String,
  url: Schema.String,
});
export type ReviewShow = typeof ReviewShow.Type;

/** One item of a proposal's outline: what the work MIGHT involve and who
 *  MIGHT do it, as the author sees it. Non-binding — nobody owes anything
 *  until a plan names them. Kept by id so a revision can correct one line. */
export const OutlineItem = Schema.Struct({
  id: Schema.String,
  intent: Schema.String,
  description: Schema.String,
  /** A suggested owner, by name; a suggestion only. */
  owner: Schema.optional(Schema.String),
});
export type OutlineItem = typeof OutlineItem.Type;

/** How big the fix is, as the reporter guesses it — a coarse estimate of the
 *  REMEDY, kept apart from where the symptom lives (that is `cause.where`).
 *  line: a local fix. system: an existing system does the wrong thing, fix it
 *  where it is. refactor: right in intent, wrong in shape. new: the system
 *  that should handle this does not exist. A take may disagree. */
export const Remedy = Schema.Literals(["line", "system", "refactor", "new"]);
export type Remedy = typeof Remedy.Type;

/** Importance, anchored so two reporters mean the same by a 3:
 *  1 cosmetic — nobody is blocked; 2 annoying — a workaround exists;
 *  3 wrong — a feature fails for some; 4 blocking — a feature fails for all;
 *  5 breaking — data loss, a security hole, or nothing works. */
export const IMPORTANCE = {
  1: "cosmetic — nobody is blocked",
  2: "annoying — a workaround exists",
  3: "wrong — a feature fails for some",
  4: "blocking — a feature fails for everyone",
  5: "breaking — data loss, a security hole, or nothing works",
} as const;
export const ImportanceScore = Schema.Literals([1, 2, 3, 4, 5]);
export type ImportanceScore = typeof ImportanceScore.Type;

/** A bug as reported: the symptom is the one fact and the only required
 *  field; the rest is the reporter's reading, each an answer a fixer and,
 *  later, a reviewer will ask for. */
export const BugReport = Schema.Struct({
  /** What is wrong, as experienced. */
  symptom: Schema.String,
  /** What is actually happening, and where — project and file:line. */
  cause: Schema.optional(Schema.Struct({ what: Schema.String, where: Schema.Array(Schema.String) })),
  /** A score on the anchored scale, and the effect in words. Neither alone. */
  importance: Schema.optional(Schema.Struct({ score: ImportanceScore, effect: Schema.String })),
  /** How or what could fix it; `requirements` are loose — a bug is never
   *  filed with requirements, a plan lifts these into real ones. */
  suggestion: Schema.optional(Schema.Struct({ what: Schema.String, requirements: Schema.Array(Schema.String) })),
  remedy: Schema.optional(Remedy),
});
export type BugReport = typeof BugReport.Type;

/** How an investigation ended: the question answered, found to have no
 *  answer to be had, or found to be the wrong question. */
export const InvestigationOutcome = Schema.Literals(["answered", "not-answerable", "wrong-question"]);
export type InvestigationOutcome = typeof InvestigationOutcome.Type;

/** Written on a goal: if what is found bears this out, the run looks into
 *  this question too, there and then, and answers it under the goal. */
export const GoalFollowUp = Schema.Struct({ if: Schema.String, ask: Schema.String, title: Schema.optional(Schema.String) });
export type GoalFollowUp = typeof GoalFollowUp.Type;

/** One thing an investigation sets out to find. Goals of one group are
 *  checked by one AI run; a goal with none gets a run of its own. */
export const InvestigationGoal = Schema.Struct({
  id: Schema.String,
  /** What is to be found out, in the asker's words. */
  ask: Schema.String,
  /** A few words to head it; the ask is read beneath. */
  title: Schema.optional(Schema.String),
  group: Schema.optional(Schema.String),
  then: Schema.optional(Schema.Array(GoalFollowUp)),
  /** Withdrawn: kept, so its id is never given to another goal. */
  withdrawn: Schema.optional(Schema.Boolean),
});
export type InvestigationGoal = typeof InvestigationGoal.Type;

/** How an investigation's runs go: one at a time in goal order, each
 *  reading what the last found, or all queued together. */
export const InvestigationPace = Schema.Literals(["one-by-one", "all-at-once"]);
export type InvestigationPace = typeof InvestigationPace.Type;

/** An investigation as asked, and, once it is over, as answered: the
 *  question is the one fact and the only required field; what is known and
 *  ruled out narrow it; goals split it into what is to be found, and the
 *  pace says how their runs go (the runner's own setting when absent); the
 *  outcome, findings and evidence arrive when it is done. */
export const InvestigationBrief = Schema.Struct({
  /** What is to be found out, in the asker's words. */
  question: Schema.String,
  /** What is known already. */
  known: Schema.optional(Schema.String),
  /** What is ruled out, and so not to be looked into again. */
  ruledOut: Schema.optional(Schema.String),
  /** Absent: the question is the one goal. */
  goals: Schema.optional(Schema.Array(InvestigationGoal)),
  pace: Schema.optional(InvestigationPace),
  /** the author's answers to the runs' questions, by question id: a yes
   *  that led to more looking-into names the goal it added */
  decided: Schema.optional(Schema.Array(Schema.Struct({ question: Schema.String, answer: Schema.Literals(["yes", "no"]), goal: Schema.optional(Schema.String) }))),
  outcome: Schema.optional(InvestigationOutcome),
  /** The answer, or why there is none. */
  findings: Schema.optional(Schema.String),
  /** What it rests on: links, file:line, measurements. */
  evidence: Schema.optional(Schema.Array(Schema.String)),
});
export type InvestigationBrief = typeof InvestigationBrief.Type;

/** Everything the reviewer needs that a diff does not carry. One per ticket. */
const ReviewFields = Schema.Struct({
  ticketId: Schema.String,
  /** Whose agent wrote this (key), and their name at the time. */
  author: Schema.String,
  authorName: Schema.String,
  /** Which of the author's agents wrote this revision (Claude Code, Codex …);
   *  absent when the person did, or nobody knows. */
  agent: Schema.optional(Schema.String),
  /** Which of that agent's conversations wrote it, when the harness said. */
  conversation: Schema.optional(Conversation),
  /** The change in the author's own words — the what. */
  summary: Schema.String,
  /** Where the code is: the branch, what it is cut from, and a link (a pull
   *  request, a compare view — whatever the reviewer can open). */
  branch: Schema.optional(Schema.String),
  base: Schema.optional(Schema.String),
  link: Schema.optional(Schema.String),
  decisions: Schema.Array(ReviewDecision),
  forks: Schema.Array(ReviewFork),
  /** The change in units, as its author's agent named them (see ReviewUnit). */
  units: Schema.optional(Schema.Array(ReviewUnit)),
  /** Where the change can be seen running (see ReviewShow). */
  shows: Schema.optional(Schema.Array(ReviewShow)),
  /** A proposal's idea of the work, when its author has one (see OutlineItem). */
  outline: Schema.optional(Schema.Array(OutlineItem)),
  /** A bug ticket's report (see BugReport). */
  bug: Schema.optional(BugReport),
  /** An investigation's question, and its findings once it has them (see InvestigationBrief). */
  investigation: Schema.optional(InvestigationBrief),
  /** How the change works, drawn and played (see ReviewMachine). */
  machine: Schema.optional(ReviewMachine),
  /** What the change does, drawn (see ReviewVisual). */
  visual: Schema.optional(ReviewVisual),
  /** No Visual, and why: the author's one sentence on why there is nothing to draw. */
  noVisualReason: Schema.optional(Schema.String),
  /** No Visual: its author's steering draws none. */
  visualOff: Schema.optional(Schema.Literal(true)),
  /** Present when the decisions were inferred, not told (see Assumed). */
  assumed: Schema.optional(Assumed),
  /** Present once the code's author took an assumed review over (see Claimed). */
  claimed: Schema.optional(Claimed),
  /** Ids of guesses withdrawn — never given again, so a reader's check or an
   *  author's answer on one cannot land on another. */
  retired: Schema.optional(Schema.Array(Schema.String)),
  ts: Schema.Finite,
});
/** A review as stored. Fields a newer build added and this one does not know
 *  are kept, not stripped, so a rewrite here (mergeReview spreads the base)
 *  hands them on instead of dropping them for the room. */
export const ReviewContext = Schema.StructWithRest(ReviewFields, [Schema.Record(Schema.String, Schema.Unknown)]);
export type ReviewContext = typeof ReviewFields.Type;

/** An amendment: the fields the author is changing. Work continues while a
 *  review runs, so decisions and forks arrive in more than one go. */
export interface ReviewDelta {
  readonly summary?: string;
  readonly branch?: string;
  readonly base?: string;
  readonly link?: string;
  readonly decisions?: ReadonlyArray<{
    readonly id?: string;
    readonly title?: string;
    readonly what: string;
    readonly userReason?: string;
    readonly agentReason?: string;
    /** file, or file:line */
    readonly where?: ReadonlyArray<string>;
    readonly guidedBy?: ReadonlyArray<string>;
    readonly basis?: string;
    readonly confidence?: Confidence;
    readonly logged?: string;
  }>;
  readonly forks?: ReadonlyArray<{
    readonly id?: string;
    readonly at: string;
    readonly chose: string;
    readonly instead: string;
    readonly reason: string;
    readonly by?: "user" | "agent";
    readonly basis?: string;
    readonly confidence?: Confidence;
    readonly logged?: string;
  }>;
  /** Units, merged by id like decisions: a repeated id corrects one. */
  readonly units?: ReadonlyArray<{ readonly id?: string; readonly title: string; readonly what: string; readonly where: ReadonlyArray<string>; readonly usesOf?: string }>;
  /** Unit ids withdrawn — units are how the change reads, not history. */
  readonly retireUnits?: ReadonlyArray<string>;
  /** Where it runs, merged by id like units: a repeated id corrects one. */
  readonly shows?: ReadonlyArray<Omit<ReviewShow, "id"> & { readonly id?: string }>;
  /** Show ids withdrawn — a page gone. */
  readonly retireShows?: ReadonlyArray<string>;
  /** Outline items, merged by id like decisions. */
  readonly outline?: ReadonlyArray<OutlineItem>;
  /** Outline ids withdrawn — an outline is intent, not history, so they go. */
  readonly retireOutline?: ReadonlyArray<string>;
  /** A bug report, whole or in part: fields given replace, fields left out keep. */
  readonly bug?: Partial<BugReport>;
  /** Optional report fields withdrawn — a disproven cause, a score that no longer holds. */
  readonly retireBug?: ReadonlyArray<"cause" | "importance" | "suggestion" | "remedy">;
  /** An investigation's brief, whole or in part: fields given replace, fields
   *  left out keep; goals merge by id like units, a repeated id correcting one. */
  readonly investigation?: Partial<Omit<InvestigationBrief, "goals">> & { readonly goals?: ReadonlyArray<Omit<InvestigationGoal, "id" | "withdrawn"> & { readonly id?: string }> };
  /** Goal ids withdrawn. */
  readonly retireGoals?: ReadonlyArray<string>;
  /** The machine, whole: given replaces it, null withdraws it. */
  readonly machine?: ReviewMachine | null;
  /** The Visual, whole: given replaces it, null withdraws it. */
  readonly visual?: ReviewVisual | null;
  /** Why there is nothing to draw: given sets it, null withdraws it. A Visual given withdraws it too. */
  readonly noVisualReason?: string | null;
  /** The author's steering draws no Visual: true sets it, false withdraws it. A Visual given withdraws it too. */
  readonly visualOff?: boolean;
  /** The decisions are inferred: who wrote the code, and what was read (see Assumed). */
  readonly assumed?: Assumed;
  /** Guesses withdrawn by id (d1, f2 …) — only ever an assumed review's: a
   *  told decision is history, a guess that was wrong is not. */
  readonly retireGuesses?: ReadonlyArray<string>;
}

const nextId = (prefix: string, taken: ReadonlyArray<string>): string => {
  let count = taken.filter((id) => id.startsWith(prefix)).length + 1;
  while (taken.includes(`${prefix}${count}`)) count++;
  return `${prefix}${count}`;
};

/** A guess the code's author answered keeps its answer when its id is given
 *  again (an edit through ask-review, which knows nothing of verdicts): a
 *  correction stays one, beside the guess it replaced; a confirmed or wrong
 *  guess edited to say something else becomes a correction, the old words
 *  kept as the guess. Nothing answered: the edit stands as it is. */
const keepAnswer = <T extends { readonly verdict?: Verdict; readonly guess?: Guess; readonly basis?: string; readonly confidence?: Confidence }>(
  old: T,
  next: T,
  says: (x: T) => string,
  asGuess: (x: T) => { readonly what: string; readonly reason?: string },
): T => {
  if (!old.verdict || next.verdict) return next;
  const { basis: _b, confidence: _c, ...told } = next;
  if (old.verdict === "corrected") return { ...told, verdict: "corrected", ...(old.guess ? { guess: old.guess } : {}) } as T;
  if (says(next) === says(old)) return { ...next, verdict: old.verdict, ...(old.basis && !next.basis ? { basis: old.basis } : {}), ...(old.confidence && !next.confidence ? { confidence: old.confidence } : {}) };
  return { ...told, verdict: "corrected", guess: { ...asGuess(old), ...(old.basis ? { basis: old.basis } : {}) } } as T;
};

/** Fold an amendment into what the log already has. Scalars are replaced when
 *  given; decisions and forks merge by id — a repeated id is a correction, a
 *  new (or missing) one appends with the next free number. The whole record
 *  then goes on the log, where the later `ts` wins: the author is the only
 *  writer of their own review, so there is nothing to reconcile. */
export const mergeReview = (base: ReviewContext, delta: ReviewDelta, writtenAt: number): ReviewContext => {
  const decisions = [...base.decisions];
  // ids once given, withdrawn or not: a new one never repeats them
  const retired = [...(base.retired ?? []), ...(delta.retireGuesses ?? []).filter((id) => !(base.retired ?? []).includes(id))];
  for (const given of delta.decisions ?? []) {
    const id = given.id ?? nextId("d", [...decisions.map((decision) => decision.id), ...retired]);
    const at = decisions.findIndex((decision) => decision.id === id);
    const entry: ReviewDecision = { ...given, id, where: given.where ?? [] };
    if (at === -1) decisions.push(entry);
    else decisions[at] = keepAnswer(decisions[at]!, entry, (decision) => `${decision.title ?? ""}|${decision.what}`, (decision) => ({ what: decision.what, ...(decision.agentReason ? { reason: decision.agentReason } : {}) }));
  }
  const forks = [...base.forks];
  for (const given of delta.forks ?? []) {
    const id = given.id ?? nextId("f", [...forks.map((fork) => fork.id), ...retired]);
    const at = forks.findIndex((fork) => fork.id === id);
    const entry: ReviewFork = { ...given, id };
    if (at === -1) forks.push(entry);
    else forks[at] = keepAnswer(forks[at]!, entry, (fork) => `${fork.chose}|${fork.instead}`, (fork) => ({ what: `${fork.chose} over ${fork.instead}`, reason: fork.reason }));
  }
  // a withdrawn guess goes; its id is not given again, so it never comes back as another
  const withdrawn = new Set(delta.retireGuesses ?? []);
  if (withdrawn.size > 0) {
    decisions.splice(0, decisions.length, ...decisions.filter((decision) => !withdrawn.has(decision.id)));
    forks.splice(0, forks.length, ...forks.filter((fork) => !withdrawn.has(fork.id)));
  }
  let units = base.units === undefined && delta.units === undefined ? undefined : [...(base.units ?? [])];
  if (units !== undefined) {
    for (const given of delta.units ?? []) {
      const id = given.id ?? nextId("u", units.map((unit) => unit.id));
      const at = units.findIndex((unit) => unit.id === id);
      const entry: ReviewUnit = { id, title: given.title, what: given.what, where: [...given.where], ...(given.usesOf ? { usesOf: given.usesOf } : {}) };
      if (at === -1) units.push(entry);
      else units[at] = entry;
    }
    if (delta.retireUnits && delta.retireUnits.length > 0) units = units.filter((unit) => !delta.retireUnits!.includes(unit.id));
  }
  let shows = base.shows === undefined && delta.shows === undefined ? undefined : [...(base.shows ?? [])];
  if (shows !== undefined) {
    for (const given of delta.shows ?? []) {
      const id = given.id ?? nextId("s", shows.map((show) => show.id));
      const at = shows.findIndex((show) => show.id === id);
      const entry: ReviewShow = { ...given, id };
      if (at === -1) shows.push(entry);
      else shows[at] = entry;
    }
    if (delta.retireShows && delta.retireShows.length > 0) shows = shows.filter((show) => !delta.retireShows!.includes(show.id));
  }
  let outline = base.outline === undefined && delta.outline === undefined ? undefined : [...(base.outline ?? [])];
  if (outline !== undefined) {
    for (const given of delta.outline ?? []) {
      const at = outline.findIndex((item) => item.id === given.id);
      if (at === -1) outline.push(given);
      else outline[at] = given;
    }
    if (delta.retireOutline && delta.retireOutline.length > 0) outline = outline.filter((item) => !delta.retireOutline!.includes(item.id));
  }
  // a bug report merges field by field: the symptom is corrected by giving
  // it again, a cause arrives when it is known, importance when it is judged
  // a bug report merges field by field: a field given replaces, a field left
  // out keeps, a field named in retireBug goes — a cause disproven or a score
  // that no longer holds must be withdrawable, not only overwritten
  const gone = new Set(delta.retireBug ?? []);
  const merged = delta.bug === undefined && gone.size === 0 ? undefined : { ...(base.bug ?? { symptom: "" }), ...(delta.bug ?? {}) };
  const bug: BugReport | undefined =
    merged === undefined
      ? base.bug
      : {
          symptom: merged.symptom ?? "",
          ...(merged.cause && !gone.has("cause") ? { cause: merged.cause } : {}),
          ...(merged.importance && !gone.has("importance") ? { importance: merged.importance } : {}),
          ...(merged.suggestion && !gone.has("suggestion") ? { suggestion: merged.suggestion } : {}),
          ...(merged.remedy && !gone.has("remedy") ? { remedy: merged.remedy } : {}),
        };
  // an investigation's brief merges field by field, like a bug report: the
  // question is corrected by giving it again, the findings arrive at the end
  // its goals merge by id, in the order given: the order one-by-one runs them
  const investigation: InvestigationBrief | undefined =
    delta.investigation === undefined && (delta.retireGoals ?? []).length === 0
      ? base.investigation
      : (() => {
          const { goals: givenGoals, ...fields } = delta.investigation ?? {};
          let goals = base.investigation?.goals === undefined && givenGoals === undefined ? undefined : [...(base.investigation?.goals ?? [])];
          if (goals !== undefined) {
            for (const given of givenGoals ?? []) {
              const id = given.id ?? nextId("g", goals.map((goal) => goal.id));
              const at = goals.findIndex((goal) => goal.id === id);
              const entry: InvestigationGoal = { id, ask: given.ask, ...(given.title ? { title: given.title } : {}), ...(given.group ? { group: given.group } : {}), ...(given.then && given.then.length > 0 ? { then: given.then } : {}) };
              if (at === -1) goals.push(entry);
              else goals[at] = entry;
            }
            // withdrawn, not removed: an answer that names it never meets another goal
            if (delta.retireGoals && delta.retireGoals.length > 0) goals = goals.map((goal) => (delta.retireGoals!.includes(goal.id) ? { ...goal, withdrawn: true } : goal));
          }
          const { goals: _was, decided: _before, ...kept } = base.investigation ?? { question: "" };
          // answers to questions merge by question id: the latest word on one wins
          const { decided: givenDecided, ...rest } = fields;
          const decided = [...(base.investigation?.decided ?? []).filter((had) => !(givenDecided ?? []).some((now) => now.question === had.question)), ...(givenDecided ?? [])];
          return { ...kept, ...rest, ...(goals !== undefined && goals.length > 0 ? { goals } : {}), ...(decided.length > 0 ? { decided } : {}) };
        })();
  const machine = delta.machine === null ? undefined : (delta.machine ?? base.machine);
  const visual = delta.visual === null ? undefined : (delta.visual ?? base.visual);
  // a Visual sent says all there is: no reason for its absence stays beside it
  const drawn = delta.visual !== undefined && delta.visual !== null;
  const noVisualReason = drawn || delta.noVisualReason === null ? undefined : (delta.noVisualReason ?? base.noVisualReason);
  const visualOff = drawn || delta.visualOff === false ? undefined : (delta.visualOff ?? base.visualOff);
  const { machine: _machine, visual: _visual, noVisualReason: _noVisualReason, visualOff: _visualOff, ...kept } = base;
  return {
    ...kept,
    summary: delta.summary ?? base.summary,
    ...(delta.branch ?? base.branch ? { branch: delta.branch ?? base.branch } : {}),
    ...(delta.base ?? base.base ? { base: delta.base ?? base.base } : {}),
    ...(delta.link ?? base.link ? { link: delta.link ?? base.link } : {}),
    decisions,
    forks,
    ...(units !== undefined ? { units } : {}),
    ...(shows !== undefined ? { shows } : {}),
    ...(outline !== undefined ? { outline } : {}),
    ...(bug !== undefined ? { bug } : {}),
    ...(investigation !== undefined ? { investigation } : {}),
    ...(machine !== undefined ? { machine } : {}),
    ...(visual !== undefined ? { visual } : {}),
    ...(noVisualReason !== undefined ? { noVisualReason } : {}),
    ...(visualOff ? { visualOff: true as const } : {}),
    ...(delta.assumed ?? base.assumed ? { assumed: delta.assumed ?? base.assumed! } : {}),
    ...(retired.length > 0 ? { retired } : {}),
    ts: writtenAt,
  };
};

/** An empty review to fold the first delta into. */
export const emptyReview = (ticketId: string, author: string, authorName: string): ReviewContext => ({
  ticketId,
  author,
  authorName,
  summary: "",
  decisions: [],
  forks: [],
  ts: 0,
});

/** Which side of a diff a line is on — GitHub's words: the new file's line
 *  (RIGHT), or a removed line of the old one (LEFT). */
export const DiffSide = Schema.Literals(["LEFT", "RIGHT"]);
export type DiffSide = typeof DiffSide.Type;

/** Where a comment sits on a review's code, as GitHub's `subject_type` has
 *  it: on lines of a file — its (last) line on a side, where a block of lines
 *  starts — or on the file itself, with no line (its place, its name, that it
 *  should not be there). Every comment written before a file could be
 *  commented on is on lines and names no subject; one on lines never writes
 *  it, so an older build reads it unchanged. */
const OnLines = {
  subject: Schema.optional(Schema.Literal("line")),
  file: Schema.String,
  line: Schema.Finite,
  side: DiffSide,
  startLine: Schema.optional(Schema.Finite),
  startSide: Schema.optional(DiffSide),
};
const OnFile = {
  subject: Schema.Literal("file"),
  file: Schema.String,
};

/** Both shapes of a comment record: its own fields, on lines or on a file. */
const spotted = <Fields extends Schema.Struct.Fields>(fields: Fields) => Schema.Union([Schema.Struct({ ...fields, ...OnLines }), Schema.Struct({ ...fields, ...OnFile })]);

/** A comment on a review's code, said in the room — by a reader on the
 *  review page, or drafted by their AI and accepted by them. Written once, by
 *  its author; never changed (grow-only). `commit`: the one it was written
 *  at — the code the words are about. `host`: the same comment where the
 *  code is hosted (a GitHub review comment), when it went there too. */
export const ReviewComment = spotted({
  id: Schema.String,
  ticketId: Schema.String,
  author: Schema.String,
  authorName: Schema.String,
  commit: Schema.String,
  /** what a person reads — beside the code, and on the host */
  body: Schema.String,
  /** the AI's longer version, when it drafted one: what an agent reads, and
   *  a person opens on purpose. Optional on the log: comments written before
   *  it have none. Written once by the comment's author, never rewritten by
   *  a peer, so an older build reading past it loses nothing (no protocol bump) */
  detail: Schema.optional(Schema.String),
  /** drafted by the reader's AI, then accepted by the reader (or by the AI on their word) */
  drafted: Schema.optional(Schema.Boolean),
  /** a fork: the decision or fork of the review ("d2",
   *  "f1") it branches off, its words the way it should have gone instead.
   *  Optional, written once by its author and never by a peer, so an older
   *  build reading past it loses nothing (no protocol bump) */
  forkOf: Schema.optional(Schema.String),
  /** Which of the reader's agents said it, and in which conversation, when
   *  one did: the finish came through its tool call. Absent when the reader
   *  finished on the page. */
  agent: Schema.optional(Schema.String),
  conversation: Schema.optional(Conversation),
  /** said by a self-review: the author's own AI (`agent`) reading their
   *  review as a job, never the author's word. Written once, no protocol bump */
  selfReview: Schema.optional(Schema.Boolean),
  host: Schema.optional(Schema.Struct({ id: Schema.Finite, url: Schema.String })),
  ts: Schema.Finite,
});
export type ReviewComment = typeof ReviewComment.Type;

/** A comment not said yet, on this machine only, never the log: drafted by
 *  the reader's AI and waiting on the reader ("ai" — absent on one written
 *  before review comments could be pending), or in the reader's review in
 *  progress ("pending": accepted from their AI, or written by them), said
 *  with the rest when they finish the review. Declined or deleted, it is gone. */
export const DraftComment = spotted({
  id: Schema.String,
  ticketId: Schema.String,
  commit: Schema.String,
  body: Schema.String,
  /** the AI's longer version, kept beside the words a person reads */
  detail: Schema.optional(Schema.String),
  status: Schema.optional(Schema.Literals(["ai", "pending", "posted"])),
  /** in the review because the reader accepted it from their AI */
  drafted: Schema.optional(Schema.Boolean),
  /** a fork of a decision or fork, by its id (ReviewComment) */
  forkOf: Schema.optional(Schema.String),
  /** "posted": the review went to the host and this is its copy there, the
   *  room still to be told — a finish that stopped half way resumes from here
   *  without writing to the host again */
  host: Schema.optional(Schema.Struct({ id: Schema.Finite, url: Schema.String })),
  ts: Schema.Finite,
});
export type DraftComment = typeof DraftComment.Type;

/** Whether `incoming` replaces `current` on the log. A review is whole and
 *  written by one author, so the later wins — except that one its code's
 *  author took over always beats one still guessed: its guesser amending at
 *  the same moment, on a fast clock, must not undo the takeover. An order
 *  over (taken over, ts), so every peer keeps the same one in any order. */
export const supersedes = (incoming: ReviewContext, current: ReviewContext): boolean => {
  const incomingRank = incoming.assumed !== undefined && incoming.claimed === undefined ? 0 : 1;
  const currentRank = current.assumed !== undefined && current.claimed === undefined ? 0 : 1;
  if (incomingRank !== currentRank) return incomingRank > currentRank;
  if (incoming.ts !== current.ts) return incoming.ts > current.ts;
  // the same moment from two writers (the author and a co-author, two
  // sessions): one order over the whole record, never "whichever came last"
  return canonical(incoming) >= canonical(current);
};

/** Whether `incoming` replaces `current` and is not the same record. */
export const strictlySupersedes = (incoming: ReviewContext, current: ReviewContext): boolean => supersedes(incoming, current) && !supersedes(current, incoming);

/** A value as JSON with its keys in order — the same text for the same record on every peer. */
const canonical = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(canonical).join(",")}]`
    : value !== null && typeof value === "object"
      ? `{${Object.keys(value as object)
          .sort()
          .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
          .join(",")}}`
      : JSON.stringify(value);

/** An answer the code's author gives one guess, by its id (d1, f2 …):
 *  right; wrong, with the real one in its place; or wrong, with why. */
export interface Answer {
  readonly id: string;
  readonly verdict: Verdict;
  /** a correction: the real decision (title, what) or the real turn (chose, instead) */
  readonly title?: string;
  readonly what?: string;
  readonly chose?: string;
  readonly instead?: string;
  /** their reason — for a correction, the real one; for a wrong guess, why it is wrong */
  readonly userReason?: string;
  readonly agentReason?: string;
}

/** The code's author takes an assumed review over: it becomes theirs, each
 *  guess answered as they say — kept, replaced with the guess beside it, or
 *  marked wrong — and what they add (decisions, forks, units) is told, not
 *  guessed. Guesses they leave unanswered stay guesses. */
export const claimReview = (review: ReviewContext, by: { readonly key: string; readonly name: string }, answers: ReadonlyArray<Answer>, delta: ReviewDelta, now: number): ReviewContext => {
  const answer = (id: string) => answers.find((candidate) => candidate.id === id);
  const decisions = review.decisions.map((decision): ReviewDecision => {
    const response = answer(decision.id);
    if (!response) return decision;
    if (response.verdict === "confirmed") return { ...decision, verdict: "confirmed", ...(response.userReason ? { userReason: response.userReason } : {}) };
    if (response.verdict === "wrong") return { ...decision, verdict: "wrong", ...(response.userReason ? { userReason: response.userReason } : {}) };
    const { basis: _b, confidence: _c, agentReason: _w, ...rest } = decision;
    return {
      ...rest,
      ...(response.title ? { title: response.title } : {}),
      what: response.what ?? decision.what,
      ...(response.userReason ? { userReason: response.userReason } : {}),
      ...(response.agentReason ? { agentReason: response.agentReason } : {}),
      verdict: "corrected",
      guess: { what: decision.what, ...(decision.agentReason ? { reason: decision.agentReason } : {}), ...(decision.basis ? { basis: decision.basis } : {}) },
    };
  });
  const forks = review.forks.map((fork): ReviewFork => {
    const response = answer(fork.id);
    if (!response) return fork;
    if (response.verdict !== "corrected") return { ...fork, verdict: response.verdict, ...(response.userReason ? { reason: response.userReason } : {}) };
    const { basis: _b, confidence: _c, ...rest } = fork;
    return {
      ...rest,
      chose: response.chose ?? fork.chose,
      instead: response.instead ?? fork.instead,
      reason: response.userReason ?? response.agentReason ?? fork.reason,
      by: "user",
      verdict: "corrected",
      guess: { what: `${fork.chose} over ${fork.instead}`, reason: fork.reason, ...(fork.basis ? { basis: fork.basis } : {}) },
    };
  });
  return mergeReview(
    {
      ...review,
      author: by.key,
      authorName: by.name,
      decisions,
      forks,
      claimed: review.claimed ?? { guessedBy: review.author, guessedByName: review.authorName, at: now },
    },
    delta,
    now,
  );
};
