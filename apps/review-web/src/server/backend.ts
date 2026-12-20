import { Context, Effect, Stream } from "effect";
import type { AuditPage, BoardData, BoardKind, TicketNext, ChatAsked, ChatSelection, ChatView, CommentSpot, InvestigationPage, MergeFor, MergeView, DefinitionResult, DraftsResult, Finish, HostView, HostWrite, HoverResult, MergeHistory, MergeProjects, PullRequests, ReviewPageData, ReviewPageHead, SinceResult, PageSettings, Parents, SubmitResult, TalkView, TicketRef, ToolId, ToolState, Verdict, WholeFileResult } from "../data";
import type { PageThemes } from "../themeData";
import type { Marks } from "../marks";

// What the review page's server functions (src/api.ts) ask of the collagen
// instance that serves them. The page declares it; the instance provides it
// (apps/cli, services/ReviewServer) when it loads this bundle — so the
// functions run in the instance's own process, on its own services, and
// nothing here imports the cli. Arguments arrive from the browser: the
// instance checks every one before acting on it.
export class ReviewBackend extends Context.Service<
  ReviewBackend,
  {
    /** the review's decisions, ticket and links alone — from the room, no diff read */
    readonly head: (ticketId: string) => Effect.Effect<ReviewPageHead | null>;
    /** the review: its decisions, its diff laid out under it, where both came from */
    readonly data: (ticketId: string) => Effect.Effect<ReviewPageData | null>;
    /** the review's state as a token — its decisions' revision, the ticket, the
     *  branch's commit in the clone — current first, then each time it
     *  moves; a reconnect starts again from the current one */
    readonly changes: (ticketId: string) => Stream.Stream<string>;
    /** what the type checker says at a position — of the code at `commit`, the one the page shows */
    readonly hover: (ticketId: string, file: string, line: number, col: number, commit: string) => Effect.Effect<HoverResult>;
    readonly definition: (ticketId: string, file: string, line: number, col: number, commit: string) => Effect.Effect<DefinitionResult>;
    /** start the review's server for a language at `commit`, so it reads the project before the first hover */
    readonly warm: (ticketId: string, tool: ToolId, commit: string) => Effect.Effect<void>;
    /** a language server's state, now and each time it changes — installing,
     *  ready, failed, a notice it asked to show */
    readonly tool: (tool: ToolId) => Stream.Stream<ToolState>;
    readonly install: (tool: ToolId) => Effect.Effect<ToolState | null>;
    /** a file whole at `commit` — the one the page's diff was read at, never the branch's tip now */
    readonly wholeFile: (ticketId: string, file: string, commit: string) => Effect.Effect<WholeFileResult>;
    /** a file's changes from `from` (where it was viewed) to `to` (the commit the page shows) */
    readonly since: (ticketId: string, file: string, from: string, to: string) => Effect.Effect<SinceResult>;
    /** the review on its host: who is signed in, its pull request, that request's line comments, the stack */
    readonly host: (ticketId: string) => Effect.Effect<HostView>;
    /** finish the reader's review: its pending comments said — on the pull request as one review with
     *  their verdict and words, and in the room; `commit`: the one the page shows; `shownAs`: the
     *  login the page shows signed in — a write under anyone else is refused; `seen`: this finish's
     *  own id and the pending comments the page showed — done once, and refused if the review changed */
    readonly submit: (ticketId: string, verdict: Verdict, body: string, commit: string | null, shownAs: string | null, seen: Finish) => Effect.Effect<SubmitResult>;
    /** a single comment, said at once — on lines, or on a whole file — at the commit the page shows */
    readonly comment: (ticketId: string, spot: CommentSpot, body: string, commit: string, shownAs: string | null) => Effect.Effect<HostWrite>;
    /** a comment into the reader's review — on lines, or on a whole file: pending, said when they finish it;
     *  `forkOf`: the decision or fork it forks, when it is a fork */
    readonly addToReview: (ticketId: string, spot: CommentSpot, body: string, commit: string, forkOf: string | null) => Effect.Effect<HostWrite>;
    /** the comments on the review collagen holds: the AI's drafts and the pending review here, and what the room has said */
    readonly talk: (ticketId: string) => Effect.Effect<TalkView>;
    /** accept AI drafts (by id, or all: null) into the review — with the reader's words where edited */
    readonly accept: (ticketId: string, ids: ReadonlyArray<string> | null, edits: Readonly<Record<string, string>>) => Effect.Effect<DraftsResult>;
    /** new words for a draft or a pending comment */
    readonly edit: (ticketId: string, id: string, body: string) => Effect.Effect<DraftsResult>;
    /** drop drafts or pending comments (by id; or, with null, all of a kind); how many went */
    readonly drop: (ticketId: string, ids: ReadonlyArray<string> | null, kind: "ai" | "pending") => Effect.Effect<number>;
    /** a comment not said yet, kept where its code stands now — one whose code changed, on its file */
    readonly keep: (ticketId: string, id: string) => Effect.Effect<DraftsResult>;
    /** the reader's take on a review, said in the room as theirs; `failed` rejects it, `comment` approves nothing */
    readonly take: (ticketId: string, findings: string, failed: boolean, comment: boolean) => Effect.Effect<HostWrite>;
    /** ask the review's author for its Visual (the reader's word) */
    readonly askVisual: (ticketId: string) => Effect.Effect<HostWrite>;
    /** a review the reader filed, closed: accepted as done, or dropped */
    readonly close: (ticketId: string, outcome: "done" | "dropped") => Effect.Effect<HostWrite>;
    /** what a review the reader filed grew from, still open and theirs to close */
    readonly parents: (ticketId: string) => Effect.Effect<Parents>;
    /** close, as done, one of those, beside the reader's Accept */
    readonly closeParent: (ticketId: string, parentId: string) => Effect.Effect<HostWrite>;
    /** merging for a review the reader filed: its own setting, its room's, the one in effect */
    readonly mergeView: (ticketId: string) => Effect.Effect<MergeView | null>;
    /** set a review's own merge setting; null gives it back to its room's */
    readonly setMerge: (ticketId: string, level: MergeFor | null) => Effect.Effect<MergeView | null>;
    /** one of a room's projects' open pull requests, stacks as one, with the tickets each came from; null for a room not here */
    readonly pulls: (roomId: string, project: string, fresh: boolean) => Effect.Effect<PullRequests | null>;
    /** what was merged into one of a room's projects, `shown` of them, with the tickets each came from; null for a room not here */
    readonly merges: (roomId: string, project: string, shown: number, fresh: boolean) => Effect.Effect<MergeHistory | null>;
    /** an investigation as its page reads it — now, then each time it moves
     *  (over the page's socket); null for one not here, or not shown to the reader */
    readonly investigation: (ticketId: string) => Stream.Stream<InvestigationPage | null>;
    /** the author's yes or no to a run's question on their investigation: a yes to one
     *  that leads somewhere adds that follow-up as a goal and starts it */
    readonly answerQuestion: (ticketId: string, questionId: string, answer: "yes" | "no") => Effect.Effect<HostWrite>;
    /** the person sets a canvas's final row (its label), or clears it with null: what came of it */
    readonly setFinal: (canvasId: string, row: string | null) => Effect.Effect<string>;
    /** who may set a canvas's final row, by key, as its ticket changes (over the page's socket) */
    readonly finalSetters: (canvasId: string) => Stream.Stream<ReadonlyArray<string>>;
    /** a room's audit over `days`, now, then as it moves (over the page's socket); null for a room not here */
    readonly audit: (roomId: string, days: number) => Stream.Stream<AuditPage | null>;
    /** a room's projects held here, in the reader's order; null for a room not here */
    readonly mergeProjects: (roomId: string) => Effect.Effect<MergeProjects | null>;
    /** the page's themes as collagen keeps them — now, then on every change, whoever made it
     *  (a page, the person's agent); null while it keeps none yet */
    readonly themes: Stream.Stream<PageThemes | null>;
    /** keep the page's themes: checked as a pasted theme is, then kept; what is kept now */
    readonly saveThemes: (themes: unknown) => Effect.Effect<PageThemes>;
    /** a review's viewed marks, the reader's own — now, then on every change, the agent's too */
    readonly viewed: (ticketId: string) => Stream.Stream<Marks>;
    /** keep a file's viewed mark, or (null) take it back: checked, then kept; the review's marks now */
    readonly setViewed: (ticketId: string, file: string, mark: unknown) => Effect.Effect<Marks>;
    /** the person's switches the page wears — now, then on every change, whoever made it */
    readonly pageSettings: Stream.Stream<PageSettings>;
    /** the assistant the ask-AI chat is, or (null) the plain chat: checked, then kept (set-settings assistant) */
    readonly setAssistant: (assistant: unknown) => Effect.Effect<void>;
    /** the reader's conversation with their AI on the review, whole — now, then on every change */
    readonly chat: (ticketId: string) => Stream.Stream<ChatView>;
    /** a room's board, by its short id: its tickets in to do, in progress and done — everything or one epic's, done lately or all of it */
    readonly board: (roomShort: string, epic: string | null, allDone: boolean, kinds: ReadonlyArray<BoardKind>) => Effect.Effect<BoardData | null>;
    /** the board's state as a token, current first, then each time it moves */
    readonly boardChanges: (roomShort: string) => Stream.Stream<string>;
    /** what a ticket waits on: the jobs running on it (the reader's own, and those peers share) and who it waits on next — now, then on every change */
    readonly next: (ticketId: string) => Stream.Stream<TicketNext>;
    /** ask their AI — about lines they selected, or not — at `commit`, the one the page shows */
    readonly ask: (ticketId: string, question: string, selection: ChatSelection | null, commit: string | null) => Effect.Effect<ChatAsked>;
    /** ask the review's author's AI what an answer could not settle (the reader's word) */
    readonly forward: (ticketId: string, turnId: string) => Effect.Effect<ChatAsked>;
    /** in the author's place: the reader's AI assumes the reason a question asked (or assumes and critiques it) */
    readonly instead: (ticketId: string, turnId: string, mode: "assume" | "critique") => Effect.Effect<ChatAsked>;
    /** stop the answer under way */
    readonly stopAnswer: (ticketId: string) => Effect.Effect<void>;
    /** a new conversation: the one before kept among the review's earlier chats */
    readonly newChat: (ticketId: string) => Effect.Effect<void>;
    /** back to an earlier chat: the current one set aside in its place */
    readonly reopenChat: (ticketId: string, chatId: string) => Effect.Effect<void>;
  }
>()("review-web/ReviewBackend") {}

let backend: ReviewBackend["Service"] | null = null;

/** The instance hands over its implementation once, before serving. */
export const provideBackend = (impl: ReviewBackend["Service"]): void => {
  backend = impl;
};

const provided = (): ReviewBackend["Service"] => {
  if (!backend) throw new Error("the review page's backend is not provided");
  return backend;
};

/** Run an effect on the backend, for a server function. */
export const run = <A>(operation: (service: ReviewBackend["Service"]) => Effect.Effect<A>): Promise<A> => Effect.runPromise(operation(provided()));

/** A stream from the backend, as a live server function returns it. */
export const stream = <A>(operation: (service: ReviewBackend["Service"]) => Stream.Stream<A>): AsyncIterable<A> => Stream.toAsyncIterable(operation(provided()));
