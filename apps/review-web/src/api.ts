import { GET } from "@solidjs/web/server-functions";
import type { AssistantId, BoardData, BoardKind, ChatAsked, ChatSelection, CommentSpot, MergeFor, MergeView, DefinitionResult, DraftsResult, Finish, HostView, HostWrite, HoverResult, MergeHistory, MergeProjects, PullRequests, ReviewPageData, ReviewPageHead, SinceResult, Parents, SubmitResult, TalkView, TicketRef, ToolId, ToolState, Verdict, WholeFileResult } from "./data";
import type { Mark, Marks } from "./marks";
import type { PageThemes } from "./themeData";
import { run, stream } from "./server/backend";

// The page's server functions: called on the page like any function, run in
// the collagen instance on its own services (server/backend). Reads are
// GETs, so Solid can cache and refresh them; installing a tool and starting
// its server are not. Nothing else goes between the page and the instance.

/** The review without its diff — a call of its own, so the page stands on
 *  the decisions while the code is still being read. */
export const reviewHead = GET(async (ticketId: string): Promise<ReviewPageHead | null> => {
  "use server";
  return run((backend) => backend.head(ticketId));
});

/** A room's board, by its short id: its tickets in to do, in progress and done. */
export const boardData = GET(async (roomShort: string, epic: string | null, allDone: boolean, kinds: ReadonlyArray<BoardKind>): Promise<BoardData | null> => {
  "use server";
  return run((backend) => backend.board(roomShort, epic, allDone, kinds));
});

export const reviewData = GET(async (ticketId: string): Promise<ReviewPageData | null> => {
  "use server";
  return run((backend) => backend.data(ticketId));
});

/** The reader's yes or no to a run's question — only ever on their click. Not
 *  a read: Solid refuses it from any page but this one. */
export const answerQuestion = async (ticketId: string, questionId: string, answer: "yes" | "no"): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.answerQuestion(ticketId, questionId, answer));
};

/** The person makes a row final on a canvas (its label), or clears it with
 *  null — only ever on their click. What came of it. */
export const setFinal = async (canvasId: string, row: string | null): Promise<string> => {
  "use server";
  return run((backend) => backend.setFinal(canvasId, row));
};

/** Types and peeks are of the code at the commit the page shows — the same
 *  code the reader is pointing at, even after the branch has moved on. */
export const hoverAt = GET(async (ticketId: string, file: string, line: number, col: number, commit: string): Promise<HoverResult> => {
  "use server";
  return run((backend) => backend.hover(ticketId, file, line, col, commit));
});

export const definitionAt = GET(async (ticketId: string, file: string, line: number, col: number, commit: string): Promise<DefinitionResult> => {
  "use server";
  return run((backend) => backend.definition(ticketId, file, line, col, commit));
});

/** Start the review's server for a language as the page opens, at the
 *  commit it shows — it reads the project while the reader reads the diff. */
export const warmTypes = async (ticketId: string, tool: ToolId, commit: string): Promise<void> => {
  "use server";
  return run((backend) => backend.warm(ticketId, tool, commit));
};

/** Install a language server — only ever on the reader's click. */
export const installTool = async (tool: ToolId): Promise<ToolState | null> => {
  "use server";
  return run((backend) => backend.install(tool));
};

/** A file whole at the commit the page shows: its added-line marks and its
 *  scroll target come from that commit's diff, so the file must be that
 *  commit's too — even when the branch has moved since. */
export const wholeFile = GET(async (ticketId: string, file: string, commit: string): Promise<WholeFileResult> => {
  "use server";
  return run((backend) => backend.wholeFile(ticketId, file, commit));
});

/** What moved in a file from the commit it was viewed at to the commit the
 *  page shows — exactly those two, so the changes sit where the page's hunks are. */
export const sinceViewed = GET(async (ticketId: string, file: string, from: string, to: string): Promise<SinceResult> => {
  "use server";
  return run((backend) => backend.since(ticketId, file, from, to));
});

/** The review on its host — a call of its own, so the diff never waits on
 *  the network: who is signed in, its pull request, its line comments, the
 *  stack its branch sits in. Read again as the review's state moves. */
export const hostView = GET(async (ticketId: string): Promise<HostView> => {
  "use server";
  return run((backend) => backend.host(ticketId));
});

/** Finish the reader's review — only ever on their click: its pending
 *  comments said, on the pull request as one review with their verdict and
 *  words, and in the room. Not a read: Solid refuses it from any page but
 *  this one. */
export const submitReview = async (ticketId: string, verdict: Verdict, body: string, commit: string | null, shownAs: string | null, seen: Finish): Promise<SubmitResult> => {
  "use server";
  return run((backend) => backend.submit(ticketId, verdict, body, commit, shownAs, seen));
};

/** A single comment — on a line, a block of lines, or a whole file — at the
 *  commit the page shows, said at once (GitHub's "Add single comment"): in
 *  the room as the reader's, and on the pull request too when there is an
 *  open one. */
export const sendComment = async (ticketId: string, spot: CommentSpot, body: string, commit: string, shownAs: string | null): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.comment(ticketId, spot, body, commit, shownAs));
};

/** The comments on the review collagen holds: what the reader's AI drafted
 *  (waiting on them, this machine's own) and what has been said in the room.
 *  Read again as the review's state moves — a new draft moves it. */
export const talkView = GET(async (ticketId: string): Promise<TalkView> => {
  "use server";
  return run((backend) => backend.talk(ticketId));
});

/** A comment into the reader's review — on lines, or on a whole file: pending, said when they finish it.
 *  `forkOf` makes it a fork of that decision or fork. */
export const addToReview = async (ticketId: string, spot: CommentSpot, body: string, commit: string, forkOf: string | null = null): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.addToReview(ticketId, spot, body, commit, forkOf));
};

/** Accept the AI's drafts — by id, or all (null) — into the reader's review;
 *  `edits` holds words the reader changed. */
export const acceptDrafts = async (ticketId: string, ids: ReadonlyArray<string> | null, edits: Readonly<Record<string, string>>): Promise<DraftsResult> => {
  "use server";
  return run((backend) => backend.accept(ticketId, ids, edits));
};

/** New words for a draft or a pending comment. */
export const editDraft = async (ticketId: string, id: string, body: string): Promise<DraftsResult> => {
  "use server";
  return run((backend) => backend.edit(ticketId, id, body));
};

/** Drop drafts or pending comments — by id; or, with null, every one of a
 *  kind: the AI's ("ai") or the review's ("pending"). */
export const dropDrafts = async (ticketId: string, ids: ReadonlyArray<string> | null, kind: "ai" | "pending"): Promise<number> => {
  "use server";
  return run((backend) => backend.drop(ticketId, ids, kind));
};

/** Keep a comment not said yet where its code stands now — one whose code
 *  changed, on its file. */
export const keepDraft = async (ticketId: string, id: string): Promise<DraftsResult> => {
  "use server";
  return run((backend) => backend.keep(ticketId, id));
};

/** The merges page's read: one of a room's projects, `shown` of its
 *  merges, and the tickets each came from, from one moment — from scratch
 *  when `fresh` (the reader's refresh). */
export const mergeHistory = GET(async (roomId: string, project: string, shown: number, fresh: boolean): Promise<MergeHistory | null> => {
  "use server";
  return run((backend) => backend.merges(roomId, project, shown, fresh));
});

/** The pull requests page's read: one of a room's projects' open pull
 *  requests and the tickets each came from, from one moment — read from the
 *  host again when `fresh` (the reader's refresh). */
export const pullRequests = GET(async (roomId: string, project: string, fresh: boolean): Promise<PullRequests | null> => {
  "use server";
  return run((backend) => backend.pulls(roomId, project, fresh));
});

/** A room's projects held here, in the reader's order: where /room/<room>/merges goes. */
export const mergeProjects = GET(async (roomId: string): Promise<MergeProjects | null> => {
  "use server";
  return run((backend) => backend.mergeProjects(roomId));
});

/** The reader's take on someone else's review, from the page — said in the
 *  room as theirs, as their agent's post-review would; `failed` rejects it,
 *  `comment` approves nothing. */
export const takeReview = async (ticketId: string, findings: string, failed: boolean, comment = false): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.take(ticketId, findings, failed, comment));
};

/** Ask a review's author for its Visual, from its empty tab. */
export const askVisual = async (ticketId: string): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.askVisual(ticketId));
};

/** Close a review the reader filed: accepted as done, or dropped. */
export const closeReview = async (ticketId: string, outcome: "done" | "dropped"): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.close(ticketId, outcome));
};

/** What a review the reader filed grew from, still open and theirs to close,
 *  and whether their setting ticks it. */
export const reviewParents = async (ticketId: string): Promise<Parents> => {
  "use server";
  return run((backend) => backend.parents(ticketId));
};

/** Close, as done, a ticket a review the reader filed grew from. */
export const closeParent = async (ticketId: string, parentId: string): Promise<HostWrite> => {
  "use server";
  return run((backend) => backend.closeParent(ticketId, parentId));
};

/** Merging for a review the reader filed, as it stands. */
export const mergeView = async (ticketId: string): Promise<MergeView | null> => {
  "use server";
  return run((backend) => backend.mergeView(ticketId));
};

/** Set a review's own merge setting; null gives it back to its room's. */
export const setMerge = async (ticketId: string, level: MergeFor | null): Promise<MergeView | null> => {
  "use server";
  return run((backend) => backend.setMerge(ticketId, level));
};

/** Keep a file's viewed mark in the reader's own collagen, or (null) take
 *  it back. What comes back is the review's marks as kept. */
export const setViewed = async (ticketId: string, file: string, mark: Mark | null): Promise<Marks> => {
  "use server";
  return run((backend) => backend.setViewed(ticketId, file, mark));
};

/** Make the ask-AI chat another Office assistant, or (null) the plain chat
 *  again — as the person's agent does (set-settings assistant). Every open
 *  page follows over its settings. */
export const setAssistant = async (assistant: AssistantId | null): Promise<void> => {
  "use server";
  return run((backend) => backend.setAssistant(assistant));
};

/** Keep the page's themes in collagen — where the person's agent can choose
 *  and add them too (set-theme). What comes back is what is kept. */
export const saveThemes = async (themes: PageThemes): Promise<PageThemes> => {
  "use server";
  return run((backend) => backend.saveThemes(themes));
};

/** Ask the reader's own AI — only ever on their word — about the lines they
 *  selected (or none), at the commit the page shows. */
export const askAi = async (ticketId: string, question: string, selection: ChatSelection | null, commit: string | null): Promise<ChatAsked> => {
  "use server";
  return run((backend) => backend.ask(ticketId, question, selection, commit));
};

/** Ask the review's author's AI the question an answer could not settle —
 *  the reader's word, as their forwarding steering asks. */
export const forwardQuestion = async (ticketId: string, turnId: string): Promise<ChatAsked> => {
  "use server";
  return run((backend) => backend.forward(ticketId, turnId));
};

/** In the author's place: the reader's AI assumes the reason (or assumes and
 *  critiques it), its guess sent to the author's decisions, its critique drafted. */
export const answerInstead = async (ticketId: string, turnId: string, mode: "assume" | "critique"): Promise<ChatAsked> => {
  "use server";
  return run((backend) => backend.instead(ticketId, turnId, mode));
};

/** Stop the answer under way; what it said so far stays. */
export const stopAnswer = async (ticketId: string): Promise<void> => {
  "use server";
  return run((backend) => backend.stopAnswer(ticketId));
};

/** Start a new conversation; the one before is kept among the review's earlier chats. */
export const newChat = async (ticketId: string): Promise<void> => {
  "use server";
  return run((backend) => backend.newChat(ticketId));
};

/** Go back to an earlier chat. */
export const reopenChat = async (ticketId: string, chatId: string): Promise<void> => {
  "use server";
  return run((backend) => backend.reopenChat(ticketId, chatId));
};
