// The contract between the collagen instance and the review page: what
// the page's server functions (src/api.ts) answer. It lives with the page,
// and the cli imports it (apps/cli/src/lib/reviewView, services/ReviewView), so the two
// sides cannot drift. Plain types, no runtime: nothing here is bundled into
// the cli.

import type { CanvasPart, Frame, StickerKind } from "./canvasData";

export interface DiffLine {
  readonly kind: "+" | "-" | " ";
  readonly text: string;
  /** line number in the old file (context and removed lines) */
  readonly old?: number;
  /** line number in the new file (context and added lines) */
  readonly new?: number;
}

export interface Hunk {
  /** stable within one diff: `<file>#<n>` */
  readonly id: string;
  /** the file's new path (old path for a deletion) */
  readonly file: string;
  readonly header: string;
  readonly newStart: number;
  readonly newLines: number;
  readonly lines: ReadonlyArray<DiffLine>;
}

/** What an old ticket's decision, filed before titles, shows in its place. */
export const NO_TITLE = "Old ticket — no title";

/** A decision behind the change, as the review's decisions records it. */
export interface Decision {
  readonly id: string;
  /** Its headline, a few words; absent only on an old ticket's. */
  readonly title?: string;
  /** What was done, in a line — beneath the title. */
  readonly what: string;
  readonly userReason?: string;
  readonly agentReason?: string;
  readonly where: ReadonlyArray<string>;
  /** the skills and agent files that told the agent to do it this way */
  readonly guidedBy?: ReadonlyArray<string>;
  /** on a review built from assumptions: what the guess rests on, and how sure the AI is */
  readonly basis?: string;
  readonly confidence?: Confidence;
  /** once the code's author took it over: what they made of the guess (absent: still a guess) */
  readonly verdict?: GuessVerdict;
  /** the guess a correction replaced */
  readonly guess?: Guess;
  /** the spot on a canvas it was about, when its task's log recorded one */
  readonly design?: DecisionDesign;
  /** the entry of its task's log it came from: its code is what collagen measured */
  readonly logged?: string;
  /** when it was made, where its task's log says (ms) */
  readonly made?: number;
}

/** What the code's author made of a guess. */
export type GuessVerdict = "confirmed" | "corrected" | "wrong";

/** A guess as the AI made it, kept beside the decision that replaced it. */
export interface Guess {
  readonly what: string;
  readonly reason?: string;
  readonly basis?: string;
}

/** How sure an AI is of something it inferred rather than was told. */
export type Confidence = "high" | "medium" | "low";

/** A review built from assumptions: who wrote the code (not on collagen),
 *  and what the reader's AI read to infer the decisions. */
export interface Assumed {
  readonly author: string;
  readonly sources: ReadonlyArray<string>;
}

/** A fork: chosen over what, why, whose call. */
export interface Fork {
  readonly id: string;
  readonly at: string;
  /** what the fork was about, a few words, when its task's log said */
  readonly title?: string;
  readonly chose: string;
  readonly instead: string;
  /** the options not taken, each, when its task's log named them one by one */
  readonly options?: ReadonlyArray<string>;
  readonly reason: string;
  readonly by?: "user" | "agent";
  readonly basis?: string;
  readonly confidence?: Confidence;
  readonly verdict?: GuessVerdict;
  readonly guess?: Guess;
  /** the spot on a canvas it was about, when its task's log recorded one */
  readonly design?: DecisionDesign;
  /** the entry of its task's log it came from: its code is what collagen measured */
  readonly logged?: string;
  /** when it was made, where its task's log says (ms) */
  readonly made?: number;
}

/** A unit of the change: code that together achieves one thing, each hunk
 *  of the diff in exactly one unit, titled by what it achieves. Named by the
 *  author's agent; where it named none, a decision's code is its own unit,
 *  titled by the decision; what no decision covers is "Not explained". */
export interface Unit {
  readonly id: string;
  /** what it achieves — never a file name */
  readonly title: string;
  /** the line beneath the title */
  readonly what: string;
  readonly by: "author" | "decision" | "unexplained";
  /** hunk ids, a file's together, in diff order */
  readonly hunks: ReadonlyArray<string>;
  /** the decisions whose lines fall in this unit, by id, in the decisions' order */
  readonly decisions: ReadonlyArray<string>;
  /** the forks whose `at` falls in this unit's hunks */
  readonly forks: ReadonlyArray<Fork>;
  /** hunks here no decision covers — worth a question to the author */
  readonly unexplained: ReadonlyArray<string>;
  /** a group of repeated uses: files that only apply another unit's change,
   *  read and marked viewed together. `of`: that unit's id, when it is in
   *  the review; `differs`: the files whose changes are not the same as the
   *  rest's — a wrong grouping must not hide a real difference */
  readonly uses?: { readonly of?: string; readonly differs: ReadonlyArray<string> };
  /** each decision beside the lines of this unit's changes it names */
  readonly marks: ReadonlyArray<DecisionMark>;
}

/** A decision beside the lines it names in one change: indexes into the
 *  hunk's lines, both ends in. A pointer naming the whole file, or a line
 *  just outside the change, marks its first changed line. */
export interface DecisionMark {
  readonly decision: string;
  readonly hunk: string;
  readonly from: number;
  readonly to: number;
}

/** A test this diff adds, changes or removes: judged by its title — what it
 *  claims to protect — with its code one step away. */
export interface TestCase {
  /** its file and titles: what a reader's mark on it follows across pushes */
  readonly id: string;
  readonly file: string;
  /** the describes it sits in, outermost first */
  readonly under: ReadonlyArray<string>;
  readonly title: string;
  readonly change: "added" | "changed" | "removed";
  /** the whole test as one hunk, the lines this diff adds or removes marked */
  readonly code: Hunk;
}

/** A test file of the diff: its tests that changed, its hunks in no test
 *  (imports, helpers, setup), and the decisions and forks pointing into it. */
/** A job running on a ticket right now — the reader's own, or one a peer
 *  shares while it runs: whose, what kind, how far it says it is. */
export interface RunningJob {
  /** "you", or the peer's name */
  readonly who: string;
  readonly kind: string;
  readonly step?: number;
  readonly of?: number;
  readonly doing?: string;
  readonly since: number;
}

/** What a ticket waits on now: the jobs running on it, and who it waits on
 *  next and for what — "Awaiting alice: a review", or by hand. */
export interface TicketNext {
  readonly running: ReadonlyArray<RunningJob>;
  readonly next: { readonly who: string; readonly what: string; readonly manual: boolean } | null;
}

export interface TestFile {
  readonly file: string;
  readonly tests: ReadonlyArray<TestCase>;
  /** hunk ids */
  readonly other: ReadonlyArray<string>;
  /** decision ids */
  readonly decisions: ReadonlyArray<string>;
  readonly forks: ReadonlyArray<Fork>;
}

/** A lockfile of the diff, read as the packages its change moves; its
 *  lines one step away. `packages` is null for a format collagen does not
 *  read, whose lines are all there is. */
export interface LockFile {
  readonly file: string;
  readonly packages: ReadonlyArray<{ readonly name: string; readonly before: ReadonlyArray<string>; readonly after: ReadonlyArray<string> }> | null;
  /** hunk ids */
  readonly hunks: ReadonlyArray<string>;
}

/** A file a tool wrote or a test recorded: what made it, how much moved;
 *  its lines one step away. */
export interface GeneratedFile {
  readonly file: string;
  /** what made it: "protoc", "a test snapshot", "a code generator" */
  readonly by: string;
  readonly added: number;
  readonly removed: number;
  /** hunk ids */
  readonly hunks: ReadonlyArray<string>;
}

/** One set of translation files — the same file in each language — read as
 *  the keys its change moves, each language side by side; its lines one
 *  step away. `keys` is null when a file of it cannot be read. */
export interface TranslationSet {
  /** its path, the language left out: "src/locales/*.json" */
  readonly set: string;
  /** every language it has, the changed ones and the rest */
  readonly languages: ReadonlyArray<string>;
  readonly keys: ReadonlyArray<{ readonly key: string; readonly texts: Readonly<Record<string, { readonly before?: string; readonly after?: string }>> }> | null;
  /** hunk ids */
  readonly hunks: ReadonlyArray<string>;
}

/** A migration of the diff, read as what it does to the schema; its lines
 *  one step away. `changes` is null for a kind collagen does not read. */
export interface MigrationFile {
  readonly file: string;
  readonly changes: ReadonlyArray<{ readonly action: string; readonly table: string; readonly target?: string; readonly detail?: string; readonly losesData: boolean }> | null;
  /** it existed before the change and was edited: it may have run somewhere already */
  readonly edited: boolean;
  /** hunk ids */
  readonly hunks: ReadonlyArray<string>;
}

export interface Grouped {
  /** in reading order: what something is built from before what uses it —
   *  test files are in none: they are `tests` */
  readonly units: ReadonlyArray<Unit>;
  /** the diff's test files, apart from the code */
  readonly tests: ReadonlyArray<TestFile>;
  /** the diff's Storybook files, apart from the code and the tests: each
   *  story a case, by its name (a story's picture is not in a review) */
  readonly stories?: ReadonlyArray<TestFile>;
  /** the diff's lockfiles, apart from the code: each read as the packages it moves */
  readonly lockfiles?: ReadonlyArray<LockFile>;
  /** the diff's generated files and snapshots, apart from the code: each one line, what made it */
  readonly generated?: ReadonlyArray<GeneratedFile>;
  /** the diff's translation files, apart from the code: each set as the keys it moves, every language side by side */
  readonly translations?: ReadonlyArray<TranslationSet>;
  /** the diff's migrations, apart from the code: each as what it does to the schema */
  readonly migrations?: ReadonlyArray<MigrationFile>;
  readonly hunks: ReadonlyArray<Hunk>;
  /** per decision id, its pointers that matched no change: the code there
   *  did not move, or the decisions are older than the branch */
  readonly unmatched: Readonly<Record<string, ReadonlyArray<string>>>;
  /** forks that fall in no hunk of the diff */
  readonly looseForks: ReadonlyArray<Fork>;
  /** decisions in no unit, by id: their pointers match no change (stale
   *  after an edit or a rebase), or they point at none — still shown, the
   *  decisions are the review's whether or not the diff carries its code */
  readonly outside: ReadonlyArray<string>;
  /** which changed files use what other changed files define, read from
   *  their imports at the diff's commit; absent when the files could not be read */
  readonly links?: ReadonlyArray<Link>;
}

/** A changed file using what another defines: `names`, as the user imports
 *  them; none when it takes the whole module, or imports it for its effect. */
export interface Link {
  /** the file that uses */
  readonly from: string;
  /** the file that defines */
  readonly to: string;
  readonly names: ReadonlyArray<string>;
}

/** The review page's tabs other than the code, each at an address of its
 *  own (`#lockfiles`): where a link, or an agent's open-review, can land. */
export const REVIEW_VIEWS = ["visual", "how-it-works", "timeline", "tests", "stories", "lockfiles", "generated", "translations", "migrations"] as const;
export type ReviewView = (typeof REVIEW_VIEWS)[number];
/** What the page shows under its header: the code, unless its address names a view. */
export type Tab = "code" | ReviewView;

/** The tabs a changed file can be read in apart from the code. */
export type ApartView = Extract<ReviewView, "tests" | "stories" | "lockfiles" | "generated" | "translations" | "migrations">;

/** Each changed file read apart from the code, with the tab it is read in:
 *  never in the Code tab, never marked viewed, never counted with the code.
 *  One rule for the page and for review-progress. */
export const apartFiles = (grouped: Grouped): ReadonlyMap<string, ApartView> => {
  const apart = new Map<string, ApartView>();
  const put = (view: ApartView, files: ReadonlyArray<{ readonly file: string }> | undefined) => {
    for (const { file } of files ?? []) apart.set(file, view);
  };
  put("tests", grouped.tests);
  put("stories", grouped.stories);
  put("lockfiles", grouped.lockfiles);
  put("generated", grouped.generated);
  put("migrations", grouped.migrations);
  // a translation set names its files by their hunks
  const translated = new Set((grouped.translations ?? []).flatMap((set) => set.hunks));
  put("translations", grouped.hunks.filter((hunk) => translated.has(hunk.id)));
  return apart;
};

/** The links between the code's files, as review-progress lists them: a
 *  file read apart is in none. */
export const codeLinks = (grouped: Grouped): ReadonlyArray<Link> => {
  const apart = apartFiles(grouped);
  return (grouped.links ?? []).filter((link) => !apart.has(link.from) && !apart.has(link.to));
};

/** Where the change can be seen running: a page to open. */
export interface Show {
  readonly id: string;
  readonly title: string;
  readonly url: string;
  /** a loopback address: it runs on its author's machine */
  readonly local: boolean;
}

/** How a change works: states, the moves between them, the things that run
 *  it and where what moves them comes from, with one walk-through. `before`
 *  when the change alters a machine that was there. */
export interface Machine {
  readonly title: string;
  readonly summary: string;
  readonly sources: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly gives: string;
  }>;
  readonly actors: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly starts: string;
  }>;
  readonly now: MachineVersion;
  readonly before?: MachineVersion;
}

/** A review's Visual: the context (how it was), the problem (marked on
 *  that same example, from what the task states), and the solution (the
 *  example now, what was added or removed marked, and how it works, by its
 *  blocks). */
export interface Visual {
  readonly context: { readonly summary: string; readonly example: VisualPicture };
  readonly problem: { readonly summary: string; readonly source: string; readonly failingItems?: ReadonlyArray<number>; readonly missingItems?: ReadonlyArray<string>; readonly newFeature?: boolean };
  readonly solution: VisualBlocks & { readonly summary: string; readonly example: VisualPicture };
}

/** A context's or solution's example: its location in the product, a
 *  title, its items; on the solution, an item added or removed is marked. */
export interface VisualPicture {
  readonly location: string;
  readonly title?: string;
  readonly items: ReadonlyArray<{ readonly text: string; readonly badge?: string; readonly change?: "added" | "removed" }>;
}

/** How a Visual draws the change. */
export interface VisualBlocks {
  readonly flows?: ReadonlyArray<VisualFlow>;
  readonly interfaces?: ReadonlyArray<VisualInterface>;
  readonly unchanged?: ReadonlyArray<VisualPart & { readonly items: ReadonlyArray<VisualReference> }>;
  readonly dataModels?: ReadonlyArray<VisualPart & { readonly name: VisualReference; readonly before: ReadonlyArray<VisualField>; readonly after: ReadonlyArray<VisualField>; readonly existingData: string }>;
  readonly permissions?: ReadonlyArray<VisualPart & { readonly action: VisualReference; readonly before: string; readonly after: string }>;
  readonly automations?: ReadonlyArray<VisualPart & { readonly trigger: string; readonly handler: VisualReference; readonly result: string }>;
  readonly removals?: ReadonlyArray<VisualPart & { readonly removed: VisualReference; readonly replacement: string }>;
  /** parts of the change no block fits, each with the block it needs and
   *  the page that opens it as an issue on collagen's repository */
  readonly unsupported?: ReadonlyArray<{ readonly item: string; readonly reason: string; readonly block: { readonly name: string; readonly description: string; readonly fields: ReadonlyArray<string> }; readonly issue?: string }>;
}

/** What every block of a Visual has: its title and its decision. */
export interface VisualPart {
  readonly title: string;
  readonly decision?: string;
}

/** A thing in the code: what it is in plain words, its label as the code
 *  has it where it has one, and the file that has it. */
export interface VisualReference {
  readonly description: string;
  readonly label?: string;
  readonly file: string;
}

/** A data model's field: what it holds, and its name in the code. */
export interface VisualField {
  readonly description: string;
  readonly label: string;
}

/** Sample content as a thing looks on screen, made up: a title, and items,
 *  each with a badge beside it; `highlighted` marks the item a step's action
 *  sits on, or, on a result, the item that is new. */
export interface VisualExample {
  readonly title?: string;
  readonly items: ReadonlyArray<{ readonly text: string; readonly badge?: string; readonly highlighted?: boolean }>;
}

/** An element or a result, with an example of it. */
export interface VisualScene extends VisualReference {
  readonly example?: VisualExample;
}

/** A user flow: each step an element, an action on it and its result, and
 *  its failures (at which step, their cause, the result a person sees). */
export interface VisualFlow extends VisualPart {
  /** its location in the product */
  readonly location: string;
  readonly steps: ReadonlyArray<{ readonly element: VisualScene; readonly action: VisualReference; readonly result: VisualScene }>;
  readonly failures?: ReadonlyArray<{ readonly step: number; readonly cause: string; readonly result: string; readonly file: string }>;
}

/** What the change did to one item of an interface's input, output or errors. */
export type VisualChange = "added" | "removed" | "unchanged";

/** One item of an interface's output or errors, and what the change did to it. */
export interface VisualInterfaceItem {
  readonly description: string;
  readonly change?: VisualChange;
}

/** A tool, API endpoint or command as its caller meets it: its kind, a
 *  summary of who uses it for what, and what the change did to its input,
 *  output and errors (`added`: all of it is new). */
export interface VisualInterface {
  readonly name: VisualReference;
  readonly kind: "tool" | "endpoint" | "command";
  readonly summary: string;
  readonly added?: boolean;
  readonly decision?: string;
  readonly input: ReadonlyArray<{ readonly name: string; readonly description: string; readonly change?: VisualChange }>;
  readonly output: ReadonlyArray<VisualInterfaceItem>;
  readonly errors: ReadonlyArray<VisualInterfaceItem>;
}

/** A node's shape: an element a box, an action a pill, a result a rounded
 *  box, code double-sided, a trigger a box with a heavy start. */
export type VisualKind = "element" | "action" | "state" | "function" | "event";

/** A graph's node, in the shape of its kind. */
export interface VisualNode {
  readonly id: string;
  readonly kind: VisualKind;
  /** what it is, in plain words */
  readonly description: string;
  /** its label as the code has it */
  readonly label?: string;
  /** an example of it */
  readonly example?: VisualExample;
  /** the action drawn on its highlighted item, where the next link starts */
  readonly button?: VisualReference;
}

/** One leads to the other ("start" and "end" are the graph's ends). */
export interface VisualLink {
  readonly from: string;
  readonly to: string;
  readonly label?: string;
  readonly failure?: boolean;
}

/** What the page draws for one flow: its nodes and links, laid out by ELK. */
export interface VisualGraph {
  readonly nodes: ReadonlyArray<VisualNode>;
  readonly links: ReadonlyArray<VisualLink>;
}

/** The machine as one version of the code has it. */
export interface MachineVersion {
  readonly states: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly shows: string;
  }>;
  readonly moves: ReadonlyArray<{
    readonly from: string;
    readonly to: string;
    readonly on: string;
  }>;
  readonly play: ReadonlyArray<{
    readonly from?: string;
    readonly moves?: ReadonlyArray<{ readonly actor: string; readonly to: string }>;
    readonly says: string;
  }>;
}

/** How the reader last finished a review: their verdict, in the host's
 *  words, or — on one they filed — how they closed it. */
export type ReviewedAs = "approved" | "changes requested" | "commented" | "accepted" | "dropped";

/** The reader's own finish of a review: what, when (ms), and whether the
 *  change moved after it (a push, its decisions revised), so another is due. */
export interface YourReview {
  readonly as: ReviewedAs;
  readonly at: number;
  readonly since: boolean;
  /** how many comments the reader has said on the review */
  readonly comments?: number;
}

/** An Office assistant clippyjs draws, by its id. */
export type AssistantId = "clippy" | "bonzi" | "f1" | "genie" | "genius" | "links" | "merlin" | "peedy" | "rocky" | "rover";

/** The person's switches a page wears, as collagen keeps them. */
export interface PageSettings {
  readonly progressBar: boolean;
  /** the assistant the ask-AI chat is, and its name; null: the plain chat */
  readonly assistant: { readonly id: AssistantId; readonly name: string } | null;
}

/** How hard the agent thought on its turn, as its harness names it. */
export type Effort = "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

/** The agent that wrote something, in its parts: "Claude Code (Opus 5.5,
 *  medium effort)" is harness "Claude Code", model "Opus 5.5", effort "medium". */
export interface AgentParts {
  readonly harness: string;
  readonly model?: string;
  readonly effort?: Effort;
}

/** The review's own part of the page: its ticket, its decisions and its links,
 *  known as soon as the room is read — the diff comes after. */
export interface ReviewPageHead {
  /** the build of the page the server hands out (its entry script's name):
   *  a page of another build reloads before it draws this data */
  readonly build?: string;
  /** `mine`: the reader filed it — theirs to accept or drop; `closed`: it is over;
   *  `yours`: the reader's own finish of it in the room, when there is one */
  readonly ticket: {
    readonly id: string;
    readonly title?: string;
    readonly goal: string;
    readonly kind: string;
    readonly project: string;
    readonly mine: boolean;
    readonly closed: boolean;
    readonly yours?: YourReview;
  };
  readonly review: {
    readonly summary: string;
    readonly branch?: string;
    readonly base?: string;
    readonly link?: string;
    readonly authorName: string;
    /** which of the author's agents wrote it (Claude Code, Codex …) */
    readonly agent?: AgentParts;
    readonly decisions: ReadonlyArray<Decision>;
    readonly forks: ReadonlyArray<Fork>;
    /** present when the decisions were inferred, not told */
    readonly assumed?: Assumed;
    /** present once the code's author took it over: whose AI guessed it */
    readonly claimed?: {
      readonly guessedBy: string;
      readonly guessedByName: string;
      readonly at: number;
    };
    /** how the change works, drawn and played, when its author drew it */
    readonly machine?: Machine;
    /** what the change does, drawn, when its author drew it */
    readonly visual?: Visual;
    /** no Visual: its author's one sentence on why there is nothing to draw */
    readonly noVisualReason?: string;
    /** no Visual: its author's steering draws none */
    readonly visualOff?: boolean;
    /** no Visual: this reader asked its author for one, and it waits, or they declined */
    readonly visualAsk?: "asked" | "declined";
    /** where the change can be seen running */
    readonly shows?: ReadonlyArray<Show>;
    readonly ts: number;
  };
  readonly links: ReadonlyArray<{ readonly label: string; readonly url: string }>;
  /** the stack as the room's own reviews make it, before the host is asked:
   *  so the row stands from the first paint, the host adding its pull requests */
  readonly stack?: Stack | null;
  /** the canvases the review and the tickets it came from were drawn on, the earliest first */
  readonly canvases?: ReadonlyArray<ReviewCanvas>;
}

/** A canvas a ticket in a review's lineage was drawn on: its final row and
 *  each person's favorite, with what was said on them. */
export interface ReviewCanvas {
  /** the ticket it is for */
  readonly ticket: { readonly id: string; readonly kind: MergeTicket["kind"]; readonly title: string };
  readonly canvas: { readonly id: string; readonly name: string; readonly path: string };
  /** how many rows it holds */
  readonly rows: number;
  /** the final row first, then every other favorite, the first set first */
  readonly chosen: ReadonlyArray<ChosenRow>;
}

/** A row someone chose: the final, a favorite, or both. */
export interface ChosenRow {
  /** the canvas opened at it */
  readonly path: string;
  /** its label ("B2"), title and what it tries */
  readonly label: string;
  readonly title: string;
  readonly note?: string;
  /** set on the final row: who made it final */
  readonly final?: { readonly by: string };
  /** whose favorite it is; 'reviewed': they posted a verdict on the ticket */
  readonly favoriteOf: ReadonlyArray<{ readonly by: string; readonly reviewed?: true }>;
  readonly upvotes: number;
  readonly downvotes: number;
  /** each sticker on it that says something: a comment, or an upvote or downvote with its reason */
  readonly said: ReadonlyArray<{ readonly kind: StickerKind; readonly note: string; readonly by: string; readonly frame?: string }>;
  /** the rows it was built on, the first made first: how it landed */
  readonly from: ReadonlyArray<{ readonly label: string; readonly title: string; readonly path: string }>;
  /** set on the final row, and on a favorite of someone who posted a take:
   *  its frames, drawn as the canvas draws them */
  readonly drawn?: RowDrawn;
}

/** A row's frames in flow order, with the parts they use, to draw. */
export interface RowDrawn {
  readonly frames: ReadonlyArray<FrameDrawn>;
  readonly parts: ReadonlyArray<CanvasPart>;
}

/** A frame as the review page draws it. */
export type FrameDrawn = Pick<Frame, "id" | "name" | "device" | "theme" | "html" | "css">;

/** The spot on a canvas a decision was about, or that it is on a ticket the
 *  reader may not see: then nothing of it is said. */
export type DecisionDesign = { readonly hidden: true } | DesignSpot;

/** A decision's spot on a canvas, drawn at the smallest depth its log
 *  recorded: a part, an element on a frame, a frame, or a row. */
export interface DesignSpot {
  readonly hidden?: undefined;
  /** what the canvas calls it: "A1/Cart", "A1/Cart/pay", "part Card" */
  readonly handle: string;
  /** the canvas opened at its row or frame */
  readonly path: string;
  /** the canvas opened at the row it is on, when it is on one */
  readonly row?: string;
  /** the ticket whose canvas it is, when not the review's or its task's */
  readonly on?: { readonly kind: MergeTicket["kind"]; readonly title: string };
  /** how the decision deviates from it */
  readonly deviation?: string;
  /** what is drawn is as the decision was logged, the frame has changed
   *  since, or no record says how it was then */
  readonly moment: "logged" | "changed" | "now";
  readonly drawn: SpotDrawn;
}

/** What a spot draws: the part inside a frame using it (or alone, where none
 *  does), an element of a frame, a frame, a row — or that it is gone from
 *  the canvas. `fellBack`: the frame it named is gone, so its row is drawn. */
export type SpotDrawn =
  | { readonly at: "part"; readonly part: string; readonly frame?: FrameDrawn; readonly parts: ReadonlyArray<CanvasPart> }
  | { readonly at: "element"; readonly element: { readonly path: string; readonly name: string; readonly label?: string }; readonly frame: FrameDrawn; readonly parts: ReadonlyArray<CanvasPart> }
  | { readonly at: "frame"; readonly frame: FrameDrawn; readonly parts: ReadonlyArray<CanvasPart> }
  | { readonly at: "row"; readonly frames: ReadonlyArray<FrameDrawn>; readonly parts: ReadonlyArray<CanvasPart>; readonly fellBack?: true }
  | { readonly at: "gone"; readonly what: "row" | "part" };

export interface ReviewPageData extends ReviewPageHead {
  /** where the diff came from, in words for the page */
  readonly source: { readonly kind: "clone" | "host" | "none"; readonly detail: string };
  /** the branch's commit the diff was read at, when it came from a clone —
   *  what a file marked as viewed remembers, to show what moved since */
  readonly commit?: string;
  readonly grouped: Grouped | null;
}

/** wholeFile(ticketId, file) — the whole file as the review's
 *  branch has it, from the reader's clone, line by line; or why not. */
export type WholeFileResult =
  { readonly lines: ReadonlyArray<string> } | { readonly error: string };

/** sinceViewed(ticketId, file, from) — what changed in one file from
 *  the commit the reader viewed it at to the branch now, as hunks; or why
 *  not (the branch was rewritten and that commit is gone, say). */
export type SinceResult = { readonly hunks: ReadonlyArray<Hunk> } | { readonly error: string };

/** While a server is still reading the project, what it answers is
 *  `partial` — perhaps missing what it has not read yet — with how much it
 *  has read (`progress`, 0–100) when it says. */
export interface Reading {
  readonly partial?: true;
  readonly progress?: number;
}

/** hoverAt(ticketId, file, line, col) — what the type checker says
 *  about the symbol there: markdown (a code fence with the signature, then
 *  its doc comment), nothing, or why it could not answer. */
export type HoverResult =
  | ({ readonly markdown: string } & Reading)
  | ({ readonly none: true } & Reading)
  | { readonly missing: true }
  | { readonly error: string };

/** One declaration a symbol resolves to. `code` is the declaration itself (a
 *  function with its body), from `line`, cut at a length with `more` lines
 *  left; null where there is no file to read (TypeScript's own library). */
export interface Peek {
  readonly file: string;
  /** in the branch, in a dependency (node_modules, vendor), or part of the
   *  language itself — then `builtInto` names it */
  readonly where: "branch" | "package" | "builtin";
  readonly builtInto?: string;
  readonly line: number;
  /** the doc comment above it, as text (markers stripped), whole or null */
  readonly doc: string | null;
  readonly code: string | null;
  readonly more: number;
}

/** definitionAt(ticketId, file, line, col) */
export type DefinitionResult =
  | ({ readonly peeks: ReadonlyArray<Peek> } & Reading)
  | { readonly missing: true }
  | { readonly error: string };

/** The server was still reading the project when it answered: what it said
 *  may be incomplete. Said on the page, never shown as if it were the whole
 *  answer, and asked again by the page until it is. */
export const stillReading = (answer: HoverResult | DefinitionResult): boolean =>
  "partial" in answer && answer.partial === true;

/** How far it had read, when it said — for "reading the project · 40%". */
export const readSoFar = (answer: HoverResult | DefinitionResult): number | null =>
  "progress" in answer && typeof answer.progress === "number" ? answer.progress : null;

/** An answer that may change if asked again — partial, or a failure — is
 *  not one to keep. */
export const final = (answer: HoverResult | DefinitionResult): boolean =>
  !("error" in answer) && !("missing" in answer) && !stillReading(answer);

/** The languages the review page can ask a language server about, each
 *  answered by a tool collagen installs on the reader's click. */
export type ToolId = "typescript" | "php";

/** Which tool answers for a file, by its extension — one table, read by the
 *  instance (which files it may be asked about) and the page (which words
 *  answer to the pointer, which offer to show). */
const TOOL_OF_EXTENSION: Readonly<Record<string, ToolId>> = {
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  js: "typescript",
  jsx: "typescript",
  mjs: "typescript",
  cjs: "typescript",
  php: "php",
  phtml: "php",
};
export const toolOf = (file: string): ToolId | null =>
  TOOL_OF_EXTENSION[file.split(".").pop()?.toLowerCase() ?? ""] ?? null;
export const toolIds = (): ReadonlyArray<ToolId> => [...new Set(Object.values(TOOL_OF_EXTENSION))];

/** toolState(tool) — a pinned language server the hints need: not
 *  installed yet, being installed, or ready; installTool(tool), on the
 *  reader's click, installs it. What the offer says comes with it: the
 *  language, the tool's name, its size, and its licence where that is not
 *  open source.
 *  `notices` are messages the server itself asked to show the person. */
export interface ToolState {
  readonly tool: ToolId;
  /** the language it answers for ("PHP") and the tool itself ("Intelephense") */
  readonly language: string;
  readonly name: string;
  readonly state: "missing" | "installing" | "ready";
  readonly version: string;
  readonly size: string;
  readonly licence?: { readonly name: string; readonly url: string };
  readonly notices?: ReadonlyArray<string>;
  readonly error?: string;
}

/** Someone on the repository's host (GitHub): the person signed in through
 *  their own `gh`, or a comment's author. */
export interface HostUser {
  readonly login: string;
  readonly name?: string;
  readonly avatarUrl?: string;
}

/** The pull request a review's branch is, on its host. `mine`: the person
 *  signed in opened it — a host does not let you approve your own. */
export interface PullRequest {
  readonly number: number;
  readonly url: string;
  readonly title: string;
  readonly state: "open" | "closed" | "merged";
  readonly draft: boolean;
  readonly author: string;
  /** the commit its head is at on the host */
  readonly head: string;
  /** "approved", "changes requested", "review required" — the host's word, when it has one */
  readonly decision?: string;
  readonly mine: boolean;
}

/** A side of the pull request's diff: the new file's lines (RIGHT), or the
 *  removed lines of the old one (LEFT). */
export type DiffSide = "LEFT" | "RIGHT";

/** On lines of a file: the (last) `line` on `side`; a block runs from
 *  `startLine` on `startSide` and sits under its last line, as on GitHub.
 *  `subject` is never written for these (no comment before file comments had
 *  one); it is here to tell the two apart. */
export interface OnLines {
  readonly subject?: "line";
  readonly file: string;
  readonly line: number;
  readonly side: DiffSide;
  readonly startLine?: number;
  readonly startSide?: DiffSide;
}

/** On the file itself, with no line — its place, its name, that it should
 *  not be there — shown at the top of the file (GitHub's file comment). */
export interface OnFile {
  readonly subject: "file";
  readonly file: string;
}

/** Where a comment sits on the review's code: on lines, or on a whole file. */
export type CommentSpot = OnLines | OnFile;

/** A comment whose code changed since it was written: the branch moved, and
 *  the lines it was on were edited, taken out, or left the change. It stays,
 *  on its file, never moved onto other code — with where it was and those
 *  lines as they were. */
export interface Outdated {
  /** where it was, in words: "line +120", "lines +12 to +15" */
  readonly was: string;
  /** what became of its lines */
  readonly why: string;
  /** its lines as they were when it was written; none when they cannot be read */
  readonly quote: ReadonlyArray<string>;
}

/** A comment on the pull request's code: on a line, a block of lines, or a
 *  whole file (`CommentSpot`). */
export type LineComment = CommentSpot & {
  /** its code changed since it was written: it sits on its file */
  readonly outdated?: Outdated;
  /** the host's id for it, or collagen's own for one said only in the room */
  readonly id: string;
  readonly author: HostUser;
  readonly body: string;
  readonly url: string;
  readonly at: string;
  /** shown before the host has answered: the reader's own, on its way */
  readonly pending?: true;
  /** drafted by the reader's AI, accepted by the reader */
  readonly drafted?: true;
  /** the AI's longer version, one step away from the words shown */
  readonly detail?: string;
  /** a reply: the id of the comment it answers, in the same thread */
  readonly replyTo?: string;
  /** a fork: the decision or fork it branches off, by id */
  readonly forkOf?: string;
};

/** A review on the pull request as its host has it: who, their verdict, and
 *  what they wrote on the whole (their line comments are LineComments). */
export interface HostReview {
  readonly id: string;
  readonly author: HostUser;
  readonly verdict: "approved" | "changes requested" | "commented" | "dismissed";
  readonly body: string;
  readonly at: string;
  readonly url: string;
  /** the commit it was given at, when the host says */
  readonly commit?: string;
}

/** A comment in the pull request's conversation — on the whole, not a line —
 *  or a line comment GitHub no longer places on a line (`outdated`: where it
 *  was, as words). */
export interface HostNote {
  readonly id: string;
  readonly author: HostUser;
  readonly body: string;
  readonly at: string;
  readonly url: string;
  readonly outdated?: string;
}

/** A comment not said yet: drafted by the reader's AI and waiting on them,
 *  or pending in their review — said with the rest when they finish it. */
export type DraftView = CommentSpot & {
  readonly id: string;
  /** the commit its lines are of: the branch's now, once followed there */
  readonly commit: string;
  /** its code changed since it was written: it sits on its file, to keep there, move or delete */
  readonly outdated?: Outdated;
  readonly body: string;
  /** the AI's longer version, one step away from the words shown */
  readonly detail?: string;
  /** pending: accepted from the reader's AI */
  readonly drafted?: true;
  /** a fork: the decision or fork it branches off, by id */
  readonly forkOf?: string;
  /** pending: on the pull request already — a finish that stopped before the
   *  room had it; finishing again tells the room */
  readonly posted?: true;
};

/** talkView(ticketId) — the comments on the review's code that collagen
 *  holds: what the reader's AI drafted and what is pending in the reader's
 *  review (both this machine's only), and what has been said in the room —
 *  each with the host's id when it is on the pull request too, so the page
 *  shows it once. */
export interface TalkView {
  readonly drafts: ReadonlyArray<DraftView>;
  readonly pending: ReadonlyArray<DraftView>;
  readonly said: ReadonlyArray<LineComment & { readonly hostId?: string }>;
}

/** What changing drafts or pending comments did: how many, and each one that could not be, with why. */
export interface DraftsResult {
  readonly done: number;
  readonly failed: ReadonlyArray<{ readonly id: string; readonly error: string }>;
}

/** A review finished: its pending comments said — in the room, and with the
 *  verdict on the pull request when there is one — or why not (all of it
 *  stays pending then). */
/** A finish of the reader's review from the page: its own id (the same when
 *  it is sent again) and the ids of the pending comments the page showed. */
export interface Finish {
  readonly id: string;
  readonly pending: ReadonlyArray<string>;
}

export type SubmitResult =
  | {
      readonly ok: true;
      readonly said: number;
      /** the review on the host */
      readonly url?: string;
      /** said in the room only — why not on the host too (no pull request, say) */
      readonly roomOnly?: string;
      /** this finish was done already: nothing said again */
      readonly already?: true;
      /** a must comment in it made the review request changes */
      readonly changesRequested?: true;
    }
  | {
      readonly error: string;
      /** the review reached the host, its words and verdict with it — only the
       *  room is still to be told: a new finish is a new review */
      readonly onHost?: true;
      /** nothing was submitted: these pending comments were written on
       *  another commit, each to keep where it sits now or delete first */
      readonly held?: ReadonlyArray<string>;
    };

/** One branch of a stack: a pull request, a review in the room, or the
 *  trunk everything builds on. */
export interface StackStep {
  readonly branch: string;
  readonly label: string;
  readonly url?: string;
  readonly number?: number;
  readonly kind: "pull" | "review" | "trunk";
}

/** The stack a review's branch sits in: what it builds on, from the trunk
 *  up, and what builds on it. */
export interface Stack {
  readonly below: ReadonlyArray<StackStep>;
  readonly here: StackStep;
  /** the chain on top of it, while there is one way up */
  readonly above: ReadonlyArray<StackStep>;
  /** where several branches build on the top of that chain: each of them */
  readonly split: ReadonlyArray<StackStep>;
}

/** hostView(ticketId) — the review on its host: who is signed in, its pull
 *  request and that request's line comments, the stack; or why there is no
 *  host (no link, none collagen knows) — the stack the room's own reviews
 *  make still comes with it. Each part says why it is missing. */
export type HostView =
  | {
      readonly host: string;
      readonly viewer: HostUser | null;
      /** not signed in, or gh is not there: how to fix it */
      readonly signIn?: string;
      readonly pull: PullRequest | null;
      /** why there is no pull request, in words */
      readonly noPull?: string;
      readonly comments: ReadonlyArray<LineComment>;
      /** the reviews on the pull request, its conversation, and line comments
       *  on code that has changed since — oldest first */
      readonly reviews: ReadonlyArray<HostReview>;
      readonly conversation: ReadonlyArray<HostNote>;
      /** when the host was asked, ISO */
      readonly checkedAt: string;
      readonly stack: Stack | null;
    }
  | { readonly none: string; readonly stack: Stack | null };

/** What a review sends: a comment, an approval, or a request for changes. */
export type Verdict = "comment" | "approve" | "request-changes";

/** What the host said to a write: done (the comment as it now stands), or
 *  its refusal in words. */
/** Whose approval collagen waits for before it merges a review's pull request for its author. */
export type MergeFor = "off" | "theirs" | "mine" | "both";

/** mergeView(ticketId) — merging for a review the reader filed: its own
 *  setting (null: its room's applies), its room's, and the one in effect. */
export interface MergeView {
  readonly own: MergeFor | null;
  readonly room: MergeFor;
  readonly effect: MergeFor;
}

export type HostWrite =
  { readonly ok: true; readonly comment?: LineComment } | { readonly error: string };

/** What a review the reader filed grew from, still open and theirs, and
 *  whether their setting has it ticked to close with the review. */
export interface Parents {
  readonly tickets: ReadonlyArray<TicketRef>;
  readonly ticked: boolean;
}

/** A ticket named by id, with its headline and its kind. */
export interface TicketRef {
  readonly id: string;
  readonly title: string;
  readonly kind: MergeTicket["kind"];
}

/** A ticket a merge came from, or one that grew into it, as the merge
 *  history names it — one the reader may see. */
export interface MergeTicket {
  readonly id: string;
  readonly name: string;
  /** "you" for the reader's own */
  readonly author: string;
  readonly mine: boolean;
  readonly closed: boolean;
  readonly kind: "task" | "review" | "plan" | "proposal" | "bug" | "investigation" | "epic";
  /** what was decided on it, and why — on someone else's plan, proposal or
   *  bug, not before the reader's own take */
  readonly decisions: ReadonlyArray<MergeDecision>;
}

/** A decision on a ticket a merge came from: what, and the decisions behind it. */
export interface MergeDecision {
  readonly title: string;
  readonly what: string;
  /** what the person asked for, in their words */
  readonly userReason?: string;
  /** the agent's reason for the shape it took */
  readonly agentReason?: string;
}

/** One merge into a project's default branch, with the tickets it came from — none, often. */
export interface MergeEntry {
  readonly number: number;
  readonly url: string;
  readonly title: string;
  readonly branch: string;
  /** when it was merged, ISO */
  readonly at: string;
  /** the epics the tickets it grew from are in */
  readonly epics: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly tickets: ReadonlyArray<MergeTicket>;
}

/** A project's merges, the latest first — or why they cannot be read. */
export type ProjectHistory = { readonly project: string } & (
  | {
      readonly base: string;
      readonly merges: ReadonlyArray<MergeEntry>;
      /** more past these */ readonly more: boolean;
    }
  | { readonly none: string }
);

/** mergeHistory(roomId, project, shown, fresh) — what was merged into one
 *  of a room's projects here, as the TUI's merges tab has it: the host's
 *  merges and the room's tickets, read together. */
export interface MergeHistory {
  readonly room: string;
  /** the room's projects held here, in the reader's order: the page's tabs */
  readonly projects: ReadonlyArray<string>;
  readonly history: ProjectHistory;
  /** when it was read, ISO */
  readonly readAt: string;
}

/** mergeProjects(roomId) — a room's projects held here, in the reader's
 *  order: where its merges address sends them (the first, unless a link
 *  names one). */
export interface MergeProjects {
  readonly room: string;
  readonly projects: ReadonlyArray<string>;
}

/** What an open pull request waits on, in one word. */
export type PullState = "draft" | "changes requested" | "checks failing" | "approved" | "review" | "waiting";

/** A collagen ticket an open pull request came from, or its review. */
export interface PullTicket {
  readonly id: string;
  readonly name: string;
  readonly kind: MergeTicket["kind"];
  readonly closed: boolean;
}

/** An open pull request: what it waits on, and its review tickets. */
export interface OpenPull {
  readonly number: number;
  readonly url: string;
  readonly title: string;
  readonly branch: string;
  /** its author's login on the host */
  readonly author: string;
  readonly mine: boolean;
  readonly draft: boolean;
  /** the reader is asked to review it */
  readonly asked: boolean;
  readonly state: PullState;
  /** when it last moved, ISO */
  readonly updated: string;
  readonly reviews: ReadonlyArray<PullTicket>;
}

/** Open pull requests built on each other, as one: its parts bottom first,
 *  the order they merge in — one, alone — and the collagen tickets they
 *  came from, what each grew from first, reviews left out. */
export interface PullStack {
  readonly pulls: ReadonlyArray<OpenPull>;
  readonly chain: ReadonlyArray<PullTicket>;
  /** the address of the canvas one of its tickets is drawn on, the first that has one */
  readonly canvas?: string;
}

/** A project's open pull requests, newest stack first — or why they cannot be read. */
export type ProjectPulls = { readonly project: string } & ({ readonly stacks: ReadonlyArray<PullStack> } | { readonly none: string });

/** pullRequests(roomId, project, fresh) — one of a room's projects' open
 *  pull requests, as the TUI's pull requests tab has them: the host's and
 *  the room's tickets, read together. */
export interface PullRequests {
  readonly room: string;
  /** the room's projects held here, in the reader's order: the page's tabs */
  readonly projects: ReadonlyArray<string>;
  readonly pulls: ProjectPulls;
  /** when it was read, ISO */
  readonly readAt: string;
}

/** A finding as the investigation page draws it: the kind the run picked. */
export type AnswerBlockView =
  | { readonly kind: "verdict"; readonly verdict: "yes" | "no" | "partly"; readonly text: string }
  | { readonly kind: "points"; readonly items: ReadonlyArray<string> }
  | {
      readonly kind: "facts";
      readonly rows: ReadonlyArray<{ readonly label: string; readonly value: string }>;
    }
  | {
      readonly kind: "compare";
      readonly left: string;
      readonly right: string;
      readonly rows: ReadonlyArray<{
        readonly what: string;
        readonly left: boolean;
        readonly right: boolean;
      }>;
    }
  | {
      readonly kind: "ranking";
      readonly options: ReadonlyArray<{
        readonly name: string;
        readonly fit: "best" | "good" | "partial" | "poor";
        readonly reason?: string;
      }>;
    }
  | {
      readonly kind: "choices";
      readonly options: ReadonlyArray<{
        readonly name: string;
        readonly call: "adopt" | "maybe" | "skip";
        readonly reason?: string;
      }>;
    };

/** How an answer ended, when it is not simply answered. */
export type AnswerOutcome = "answered" | "not-answerable" | "wrong-question";

/** A follow-up written on a goal whose 'if' held, and what looking into it found. */
export interface FollowUpView {
  readonly if: string;
  readonly title: string;
  readonly outcome: AnswerOutcome;
  readonly blocks: ReadonlyArray<AnswerBlockView>;
  /** everything found, when it says more than the blocks */
  readonly more?: string;
}

/** One person's answer to a goal. */
export interface AnswerView {
  /** who answered it, by name */
  readonly by: string;
  readonly outcome: AnswerOutcome;
  readonly blocks: ReadonlyArray<AnswerBlockView>;
  /** everything found, when it says more than the blocks (an answer from
   *  before blocks has its findings here and none above) */
  readonly more?: string;
  readonly sources: ReadonlyArray<string>;
  readonly followUps: ReadonlyArray<FollowUpView>;
}

export interface GoalView {
  readonly id: string;
  /** a few words; the ask beneath */
  readonly title: string;
  /** the question as it was asked; absent when the title is all there is */
  readonly ask?: string;
  readonly answers: ReadonlyArray<AnswerView>;
}

/** A run's question for the reader: what a yes would look into next, and
 *  how it was answered. Only the investigation's author answers, while it is open. */
export interface QuestionView {
  readonly id: string;
  readonly by: string;
  readonly text: string;
  /** what a yes looks into next */
  readonly then?: string;
  readonly answer?: "yes" | "no";
  readonly canAnswer: boolean;
}

/** investigationPage(ticketId) — an investigation as its page reads it. */
export interface InvestigationPage {
  readonly id: string;
  readonly title: string;
  readonly question: string;
  readonly open: boolean;
  readonly openedBy: string;
  /** goals with an answer, of all */
  readonly done: number;
  readonly total: number;
  /** who has answered, by name */
  readonly people: ReadonlyArray<string>;
  /** each model that answered, and in how many runs */
  readonly models: ReadonlyArray<{ readonly name: string; readonly runs: number }>;
  /** its goals in their groups, in goal order; a goal in no group stands under none */
  readonly groups: ReadonlyArray<{
    readonly name: string | null;
    readonly goals: ReadonlyArray<GoalView>;
  }>;
  /** what only the reader can decide, from every answer */
  readonly questions: ReadonlyArray<QuestionView>;
}

/** audit(roomId, days) — what collagen did and what it cost, as the audit
 *  page draws it. Token figures are this machine's sessions, every room;
 *  tickets, harnesses, models and steering are the room's. */
export interface AuditPage {
  readonly room: string;
  readonly days: number;
  readonly totals: {
    readonly calls: number;
    readonly sessions: number;
    readonly collagenTokens: number;
    readonly allTokens: number;
    readonly compactions: number;
    /** the AI sessions collagen started itself (wakes, research, investigations) */
    readonly runs: number;
    /** what those sessions read and wrote, counted exactly; never priced, as a price would be a guess */
    readonly runTokens: number;
    readonly tickets: number;
    readonly openTickets: number;
  };
  /** every collagen call in the period: when, which tool and kind, and the tokens it put in the window */
  readonly calls: ReadonlyArray<{
    readonly at: string;
    readonly tool: string;
    readonly kind: string;
    readonly tokens: number;
  }>;
  /** tools whose calls got bigger: the week before against the last, with weekly averages */
  readonly growing: ReadonlyArray<{
    readonly tool: string;
    readonly from: number;
    readonly to: number;
    readonly weeks: ReadonlyArray<number>;
  }>;
  readonly tools: ReadonlyArray<{
    readonly tool: string;
    readonly kind: string;
    readonly calls: number;
    readonly tokensIn: number;
    readonly tokensOut: number;
  }>;
  /** the room's records, by the harness of the agent that wrote them */
  readonly harnesses: ReadonlyArray<{ readonly name: string; readonly acts: number }>;
  /** the room's records, by the model of the agent that wrote them */
  readonly models: ReadonlyArray<{ readonly name: string; readonly acts: number }>;
  /** collagen's own runs by kind and model */
  readonly runs: ReadonlyArray<{
    readonly kind: string;
    readonly model: string;
    readonly runs: number;
    readonly tokensIn: number;
    readonly tokensOut: number;
  }>;
  /** each time a session's window filled and was compacted: collagen's tokens in it then,
   *  the window's own size then when the log says, and collagen's largest answer in it */
  readonly compactions: ReadonlyArray<{
    readonly at: string;
    readonly collagenTokens: number;
    readonly windowTokens: number | null;
    readonly largest: string | null;
  }>;
  /** the room's tickets by kind and how each stands: open, done, or dropped */
  readonly tickets: ReadonlyArray<{
    readonly kind: string;
    readonly open: number;
    readonly done: number;
    readonly dropped: number;
  }>;
  readonly steering: ReadonlyArray<{
    readonly kind: string;
    readonly singlePlayer: string;
    readonly multiplayer: string;
  }>;
  /** runs the person's steering started on its own (act or auto), by kind, most first */
  readonly started: ReadonlyArray<{
    readonly kind: string;
    /** the steering setting that started it */
    readonly setting: string;
    readonly runs: number;
  }>;
  readonly sessions: ReadonlyArray<{
    readonly id: string;
    readonly title?: string;
    readonly harness: string;
    readonly calls: number;
    readonly share: number;
    readonly compactions: number;
  }>;
  /** every tool's definition, by kind: what it puts in every session */
  readonly definitions: ReadonlyArray<{
    readonly tool: string;
    readonly kind: string;
    readonly tokens: number;
  }>;
}
/** A line of the diff by the side it is on: a removed line by its old number, any other by its new one. */
export interface SideLine {
  readonly line: number;
  readonly side: "LEFT" | "RIGHT";
}

/** Lines the reader selected to ask their AI about, in one file of the diff. */
export interface ChatSelection {
  readonly file: string;
  readonly from: SideLine;
  readonly to: SideLine;
  /** the lines as the diff shows them, each after its +, - or space */
  readonly text: string;
}

/** One question to the reader's AI on the page, and its answer as it stands. */
export interface ChatTurn {
  readonly id: string;
  readonly question: string;
  readonly selection: ChatSelection | null;
  /** the commit the page showed when it was asked — what the selection is of */
  readonly commit: string | null;
  /** the answer so far: it grows while `state` is "answering" */
  readonly answer: string;
  /** what the AI is doing now, between words: a file it reads, a command it runs */
  readonly doing: string | null;
  readonly state: "answering" | "done" | "stopped" | "failed";
  readonly error?: string;
  /** the review's author whose AI this answer is from; absent: the reader's own AI */
  readonly from?: string;
  /** a question the decisions could not answer: offered to the author (a button,
   *  as the reader's forwarding steering asks), asked of them, or not sent */
  readonly forward?: { readonly id?: string; readonly question: string; readonly state: "offered" | "asked" | "off" };
  /** the author cannot answer for now: offer the reader their own AI's reading instead (assume the reason, or look at it critically) */
  readonly fallback?: boolean;
  /** this turn is the reader's AI's own reading in the author's place: of which question, assumed or critiqued */
  readonly about?: { readonly questionId: string; readonly mode: "assume" | "critique" };
}

/** chat(ticketId) — the reader's conversation with their AI on this review,
 *  held by their collagen: whole, again on every change. */
export interface ChatView {
  /** the reader's AI, as collagen has it set; null: none */
  readonly ai: string | null;
  /** why it cannot be asked here, in words; null: it can */
  readonly cannot: string | null;
  /** the review's author, by name: whose AI a forwarded question goes to */
  readonly author: string | null;
  readonly turns: ReadonlyArray<ChatTurn>;
  /** the review's earlier chats, newest first: a new chat keeps the one before it */
  readonly earlier: ReadonlyArray<ChatEarlier>;
}

/** An earlier chat on a review, as its menu lists it. */
export interface ChatEarlier {
  readonly id: string;
  readonly ai: string;
  /** its first question, to know it by; null: none kept */
  readonly first: string | null;
  readonly questions: number;
  /** when a new chat took its place (ISO, UTC) */
  readonly ended: string | null;
}

/** What asking said: under way, or refused in words. */
export type ChatAsked = { readonly ok: true } | { readonly error: string };

/** A kind a board's tickets can be filtered to. */
export type BoardKind = "investigation" | "proposal" | "bug" | "plan" | "task" | "review";

/** A ticket on the board: what it is and whose, and whether it is the
 *  reader's to act on now. */
export interface BoardCard {
  readonly id: string;
  readonly kind: BoardKind | "epic";
  /** the kind's glyph, as the terminal draws it */
  readonly glyph: string;
  readonly title: string;
  /** the line beneath the title */
  readonly goal: string;
  /** whose it is: "you", or the author's name */
  readonly author: string;
  readonly mine: boolean;
  /** a step of the reader's is up, or it is theirs to close */
  readonly yours: boolean;
  /** closed as dropped */
  readonly dropped: boolean;
  /** its canvas's address, when it has one */
  readonly canvas: string | null;
}

/** boardData(roomId) — a room's tickets in to do, in progress and done, as
 *  the terminal's board has them; null for a room this instance is not in. */
export interface BoardData {
  readonly room: string;
  /** the epics it can be read through, those with open tickets, the most open first */
  readonly epics: ReadonlyArray<{ readonly id: string; readonly title: string; readonly open: number }>;
  /** the epic it is read through now; null: everything */
  readonly epic: string | null;
  /** the kinds it can be filtered to, in the lists' order: those on the
   *  board without a filter, and any chosen; each with how many it shows */
  readonly kinds: ReadonlyArray<{ readonly kind: BoardKind; readonly glyph: string; readonly label: string; readonly count: number }>;
  /** the kinds it is filtered to now; empty: every kind */
  readonly chosen: ReadonlyArray<BoardKind>;
  readonly lanes: ReadonlyArray<{
    readonly column: "todo" | "doing" | "done";
    readonly label: string;
    /** each a line of work — what grew from what — the latest first */
    readonly stacks: ReadonlyArray<ReadonlyArray<BoardCard>>;
    /** done tickets left off, finished before the recent ones */
    readonly older: number;
  }>;
  /** tickets a newer collagen wrote that this build cannot place, said in a line */
  readonly unread: string | null;
}
