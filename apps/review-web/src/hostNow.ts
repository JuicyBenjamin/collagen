import { action, createMemo, createOptimistic, createSignal, isPending, NotReadyError, refresh, type Accessor, type SourceAccessor } from "solid-js";
import { acceptDrafts, addToReview, dropDrafts, editDraft, hostView, keepDraft, sendComment, submitReview, talkView } from "./api";
import type { CommentSpot, DiffSide, DraftsResult, DraftView, HostUser, HostView, HostWrite, LineComment, SubmitResult, TalkView, Verdict } from "./data";
import { diffNow } from "./diffNow";
import { onceEach } from "./sameComment";
import { ticketId } from "./ticket";

// The review on its host (GitHub), and the comments collagen holds on it, as
// the page holds them: read once the page is up and again whenever the
// review's state moves, and never in the way of the diff — GitHub is a
// network away, so a part not read yet reads as nothing here instead of
// holding the page (`ready`). Comments are the pull request's and the room's,
// each shown once; the drafts are what the reader's AI wrote, waiting on them.
// Both are optimistic: a comment posted, or a draft accepted, shows under its
// line at once and stays until the answer replaces it — or goes, with the
// reason, if it was refused; a draft declined goes at once.

type Host = Extract<HostView, { readonly host: string }>;

let view: SourceAccessor<HostView> | null = null;
/** The host's last answer, standing while it is asked again. */
let lastView: HostView | null = null;
let talk: SourceAccessor<TalkView> | null = null;
let comments: Accessor<ReadonlyArray<LineComment>> = () => [];
let setComments: (f: (l: ReadonlyArray<LineComment>) => ReadonlyArray<LineComment>) => void = () => {};
let drafts: Accessor<ReadonlyArray<DraftView>> = () => [];
let setDrafts: (f: (l: ReadonlyArray<DraftView>) => ReadonlyArray<DraftView>) => void = () => {};
let pending: Accessor<ReadonlyArray<DraftView>> = () => [];
let setPending: (f: (l: ReadonlyArray<DraftView>) => ReadonlyArray<DraftView>) => void = () => {};

/** What was last read, standing while the next is read: a list read again
 *  (the review's state moved, an action asked again) is pending a moment,
 *  and read as nothing then, every thread on the page went and came back. */
const standing = <T>(read: () => T, first: T): (() => T) => {
  let last = first;
  return () => {
    try {
      last = read();
    } catch (error) {
      if (!(error instanceof NotReadyError)) throw error;
    }
    return last;
  };
};
const saidNow = standing(() => comments(), []);
const draftsNow = standing(() => drafts(), []);
const pendingNow = standing(() => pending(), []);

/** Ask the room (and the host) again, and wait for their answers. An action
 *  that yields this keeps what it showed at once until they land, so what
 *  the reader did goes straight from shown to read: let go before, the page
 *  fell back to the answer from before it — a comment just left gone, a
 *  draft declined back — until the new one came. A read that fails leaves
 *  what was sent as it is. */
const reread = (...sources: ReadonlyArray<SourceAccessor<unknown> | null>): Promise<unknown> =>
  Promise.all(sources.flatMap((source) => (source ? [refresh(source).catch(() => undefined)] : [])));

/** A value still being read is nothing yet: the page goes on without it. */
const ready = <T>(read: () => T, otherwise: T): T => {
  try {
    return read();
  } catch (error) {
    if (error instanceof NotReadyError) return otherwise;
    throw error;
  }
};

/** Which line a comment is on: a file, a side, a line number. */
const spot = (file: string, side: DiffSide, line: number) => `${side}:${line}:${file}`;
/** Whether a comment sits on that line — never one on a whole file. */
const onLine = (comment: CommentSpot, at: string) => comment.subject !== "file" && spot(comment.file, comment.side, comment.line) === at;
/** Whether a comment is on that whole file. */
const onFile = (comment: CommentSpot, file: string) => comment.subject === "file" && comment.file === file;
/** Where a comment not said yet sits, and nothing else of it. */
const placeOf = (draft: DraftView): CommentSpot =>
  draft.subject === "file"
    ? { subject: "file", file: draft.file }
    : { file: draft.file, line: draft.line, side: draft.side, ...(draft.startLine !== undefined ? { startLine: draft.startLine, startSide: draft.startSide ?? draft.side } : {}) };

/** Lines picked for a comment, in one hunk (GitHub's own rule: a comment's
 *  lines are in one hunk of the diff), by row: where the pointer went down,
 *  and where it is now — one line, or a block dragged or shift-clicked out.
 *  One pick at a time on the page; its composer opens under its last row. */
export interface Pick {
  readonly hunk: string;
  readonly anchor: number;
  readonly focus: number;
  /** what the lines are picked for: a comment (+), or a question to the reader's AI */
  readonly for: "comment" | "ai";
}
const [pick, setPick] = createSignal<Pick | null>(null);

// When GitHub is asked again — never on a timer: when the page opens, when
// the review's state moves (a push, a revision), after anything sent from
// here, on the reader's Refresh, and when they come back to the tab after a
// while away. `asked` moves to ask again.
const [asked, setAsked] = createSignal(0);
const STALE_AFTER_MS = 60_000;
/** The page's clock for "checked 2 min ago", moved twice a minute. */
const [now, setNow] = createSignal(Date.now());
if (typeof window !== "undefined") {
  setInterval(() => setNow(Date.now()), 30_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    setNow(Date.now());
    const at = hostNow.checkedAt();
    if (at !== null && Date.now() - at > STALE_AFTER_MS) setAsked((count) => count + 1);
  });
}
/** Why a draft could not be said, by its id — kept apart from the draft, so
 *  it survives the draft coming back when the optimistic accept is undone. */
const [refusals, setRefusals] = createSignal<Readonly<Record<string, string>>>({});
const [dragging, setDragging] = createSignal(false);
/** The finish the reader is about to make, named: the same when sent again
 *  after a refusal, a new one once a finish is done. */
let finishId = crypto.randomUUID();

export const hostNow = {
  /** Made once by the page, read again each time `state` (the review's live token) moves. */
  start(state: Accessor<unknown>): void {
    const hostMemo = createMemo(() => {
      state();
      asked();
      return hostView(ticketId);
    });
    view = hostMemo;
    const talkMemo = createMemo(() => {
      state();
      return talkView(ticketId);
    });
    talk = talkMemo;
    // The room's part is read as it is, not caught: Solid then knows these
    // lists wait on it, and an action asking it again holds what it showed
    // until the answer lands. The host's is apart: the room's comments do
    // not wait on GitHub, and its last answer stands while it is asked again.
    // the pull request's comments, then the room's that are not on it — one each
    const [list, set] = createOptimistic(() => {
      const host = ready(hostMemo, null) ?? lastView;
      if (host !== null) lastView = host;
      return onceEach(host && "host" in host ? host.comments : [], talkMemo().said);
    });
    comments = list;
    setComments = set;
    const [waiting, setWaiting] = createOptimistic(() => talkMemo().drafts);
    drafts = waiting;
    setDrafts = setWaiting;
    const [inReview, setInReview] = createOptimistic(() => talkMemo().pending);
    pending = inReview;
    setPending = setInReview;
  },

  /** The review on its host, once read; null until then. Asked again, the
   *  last answer stands until the new one is in — nothing on the page goes
   *  back to waiting for it. */
  view: (): HostView | null => {
    const now = view ? ready(view, null) : null;
    if (now !== null) lastView = now;
    return now ?? lastView;
  },

  /** The host's part when there is one (a pull request may still be missing). */
  host: (): Host | null => {
    const current = hostNow.view();
    return current && "host" in current ? current : null;
  },

  /** The host's name for people — "GitHub" — or a word for it before it is read. */
  hostName: (): string => hostNow.host()?.host ?? "the host",

  /** Ask the host again now — the reader's Refresh. */
  refresh: (): void => {
    setAsked((count) => count + 1);
  },
  /** When the host was last asked (ms), or null before it has been. */
  checkedAt: (): number | null => {
    const host = hostNow.host();
    return host ? Date.parse(host.checkedAt) : null;
  },
  /** Is it being asked right now (a refresh on its way). */
  checking: (): boolean => {
    try {
      return view ? isPending(() => view!()) : false;
    } catch {
      return true;
    }
  },
  now,

  /** The stack the branch sits in, host or not (the room's reviews make one too). */
  stack: () => hostNow.view()?.stack ?? null,

  /** Can the reader comment on lines here: the diff is their clone's, at a
   *  commit — said in the room, and on the pull request too when there is one. */
  canComment: (): boolean => diffNow.commit() !== undefined,

  /** Can the reader act on the pull request from here: signed in, it is
   *  open, and it is someone else's. */
  canWrite: (): boolean => {
    const host = hostNow.host();
    // someone else's: on the reader's own, comments stay in collagen
    return host !== null && host.viewer !== null && host.pull?.state === "open" && !host.pull.mine;
  },

  /** The drafts the reader's AI left on one line (a block's on its last). */
  draftsAt: (file: string, side: DiffSide, line: number): ReadonlyArray<DraftView> => {
    const at = spot(file, side, line);
    return draftsNow().filter((draft) => onLine(draft, at));
  },
  /** The drafts the reader's AI left on a whole file. */
  draftsOn: (file: string): ReadonlyArray<DraftView> => draftsNow().filter((draft) => onFile(draft, file)),
  /** How many drafts are waiting, and their ids. */
  drafts: (): ReadonlyArray<DraftView> => draftsNow(),

  /** Accept AI drafts — these, or all (null) — into the reader's review: they
   *  show as pending in it at once, with the words as edited. */
  accept: action(function* (ids: ReadonlyArray<string> | null, edits: Readonly<Record<string, string>> = {}) {
    const chosen = draftsNow().filter((draft) => ids === null || ids.includes(draft.id));
    setDrafts((current) => current.filter((draft) => !chosen.includes(draft)));
    setPending((current) => [...current, ...chosen.map((draft) => ({ ...draft, body: edits[draft.id] ?? draft.body, drafted: true as const }))]);
    const result = (yield acceptDrafts(ticketId, ids, edits)) as DraftsResult;
    note(chosen.map((draft) => draft.id), result.failed);
    yield reread(talk);
    return result;
  }),
  /** Why a draft or a pending comment could not be taken the last time, if it could not. */
  refusal: (id: string): string | undefined => refusals()[id],
  /** Decline AI drafts — these, or all (null): gone at once, said nowhere. */
  decline: action(function* (ids: ReadonlyArray<string> | null) {
    setDrafts((current) => current.filter((draft) => ids !== null && !ids.includes(draft.id)));
    yield dropDrafts(ticketId, ids, "ai");
    yield reread(talk);
  }),

  /** The comments pending in the reader's review, and those on one line. */
  pending: (): ReadonlyArray<DraftView> => pendingNow(),
  pendingAt: (file: string, side: DiffSide, line: number): ReadonlyArray<DraftView> => {
    const at = spot(file, side, line);
    return pendingNow().filter((draft) => onLine(draft, at));
  },
  /** The readers' forks of one decision or fork in the road, by its id: said
   *  in the room, pending in the reader's review, and drafted by their AI. */
  forksOf: (id: string): { readonly said: ReadonlyArray<LineComment>; readonly pending: ReadonlyArray<DraftView>; readonly drafts: ReadonlyArray<DraftView> } => ({
    said: saidNow().filter((comment) => comment.forkOf === id),
    pending: pendingNow().filter((draft) => draft.forkOf === id),
    drafts: draftsNow().filter((draft) => draft.forkOf === id),
  }),
  /** The comments pending in the reader's review on a whole file. */
  pendingOn: (file: string): ReadonlyArray<DraftView> => pendingNow().filter((draft) => onFile(draft, file)),
  /** A comment into the reader's review — on lines, or on a whole file —
   *  pending until they finish it, shown at once. */
  addToReview: action(function* (at: CommentSpot, body: string, forkOf: string | null = null) {
    const commit = diffNow.commit();
    if (!commit) return { error: "The page does not know which commit its diff is." } as HostWrite;
    setPending((current) => [...current, { id: `new-${Date.now()}`, commit, ...at, body, ...(forkOf !== null ? { forkOf } : {}) }]);
    const result = (yield addToReview(ticketId, at, body, commit, forkOf)) as HostWrite;
    yield reread(talk);
    return result;
  }),
  /** New words for a pending comment (or a draft), shown at once. */
  edit: action(function* (id: string, body: string) {
    setPending((current) => current.map((draft) => (draft.id === id ? { ...draft, body } : draft)));
    setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, body } : draft)));
    const result = (yield editDraft(ticketId, id, body)) as DraftsResult;
    note([id], result.failed);
    yield reread(talk);
    return result;
  }),
  /** Take comments out of the reader's review — these, or all (null). */
  unpend: action(function* (ids: ReadonlyArray<string> | null) {
    setPending((current) => current.filter((draft) => ids !== null && !ids.includes(draft.id)));
    yield dropDrafts(ticketId, ids, "pending");
    yield reread(talk);
  }),
  /** The drafts and pending comments on no line the diff shows. */
  unplaced: (): ReadonlyArray<DraftView> => (diffNow.commit() ? [...pendingNow(), ...draftsNow()].filter((draft) => !shown(draft)) : []),
  /** Whether it is one of the AI's drafts, not in the review yet. */
  isDraft: (draft: DraftView): boolean => draftsNow().some((other) => other.id === draft.id),
  /** Whether a comment not said yet was written at another commit than the
   *  one the page shows — its lines may have moved since. */
  moved: (draft: DraftView): boolean => {
    const at = diffNow.commit();
    return at !== null && at !== undefined && draft.commit !== at;
  },
  /** Keep a comment not said yet where its code stands now — one whose code changed, on its file. */
  keep: action(function* (id: string) {
    const result = (yield keepDraft(ticketId, id)) as DraftsResult;
    note([id], result.failed);
    yield reread(talk);
  }),
  /** Finish the review: a verdict, words, and every pending comment, said at
   *  once — each shows as on its way until the host and the room have it;
   *  a refusal leaves the review pending, all of it. */
  submit: action(function* (verdict: Verdict, body: string): Generator<Promise<unknown>, SubmitResult, unknown> {
    const me: HostUser | null | undefined = hostNow.host()?.viewer;
    const going = pendingNow();
    setPending(() => []);
    setComments((current) => [...current, ...going.map((draft): LineComment => ({ id: `sending-${draft.id}`, author: me ?? { login: "you" }, body: draft.body, ...placeOf(draft), url: "", at: new Date().toISOString(), pending: true, ...(draft.drafted ? { drafted: true as const } : {}) }))]);
    // this finish, named — sent again it is not said twice — with the
    // review as the page showed it (a comment still on its way has no id yet)
    const seen = { id: finishId, pending: going.map((draft) => draft.id).filter((id) => !id.startsWith("new-")) };
    const result = (yield submitReview(ticketId, verdict, body, diffNow.commit() ?? null, me?.login ?? null, seen)) as SubmitResult;
    // done — or on the host already, its words with it: what comes next is a new finish
    if ("ok" in result || result.onHost) finishId = crypto.randomUUID();
    yield reread(talk, "ok" in result ? view : null);
    return result;
  }),

  /** The comments on one line, the reader's own on its way among them. */
  commentsAt: (file: string, side: DiffSide, line: number): ReadonlyArray<LineComment> => {
    const at = spot(file, side, line);
    return saidNow().filter((comment) => onLine(comment, at));
  },
  /** The comments on a whole file, the reader's own on its way among them. */
  commentsOn: (file: string): ReadonlyArray<LineComment> => saidNow().filter((comment) => onFile(comment, file)),

  /** Whether anything is said or waiting on a file: a comment, a pending
   *  comment or a draft — a file holding one is never folded out of sight. */
  talkIn: (file: string): boolean => saidNow().some((comment) => comment.file === file) || pendingNow().some((draft) => draft.file === file) || draftsNow().some((draft) => draft.file === file),

  /** Whether comments wait on the reader in a file — the AI's drafts or the
   *  ones pending in their review. Open, such a file shows its lines with
   *  their threads: not narrowed to what changed since it was viewed, not
   *  read as a document, so every one of them can be found; folded, it lists
   *  them under its header (waitingOn). */
  waitingIn: (file: string): boolean => pendingNow().some((draft) => draft.file === file) || draftsNow().some((draft) => draft.file === file),
  /** The comments waiting on the reader in a file, wherever in it they are. */
  waitingOn: (file: string): { readonly pending: ReadonlyArray<DraftView>; readonly drafts: ReadonlyArray<DraftView> } => ({
    pending: pendingNow().filter((draft) => draft.file === file),
    drafts: draftsNow().filter((draft) => draft.file === file),
  }),

  /** The lines picked for a comment, and whether the pointer is still dragging them out. */
  pick,
  dragging,
  /** The pointer went down on a line's +: a new pick there — or, with shift
   *  held, the pick in this hunk stretched to it. Dragging goes on until the
   *  button comes up, anywhere. */
  startPick: (hunk: string, row: number, stretch: boolean, purpose: Pick["for"] = "comment"): void => {
    const picked = pick();
    setPick(stretch && picked?.hunk === hunk && picked.for === purpose ? { ...picked, focus: row } : { hunk, anchor: row, focus: row, for: purpose });
    setDragging(true);
    window.addEventListener("mouseup", () => setDragging(false), { once: true });
  },
  /** The pointer passed over a line while dragging: the pick reaches it. */
  dragTo: (hunk: string, row: number): void => {
    const picked = pick();
    if (dragging() && picked?.hunk === hunk && picked.focus !== row) setPick({ ...picked, focus: row });
  },
  clearPick: (): void => {
    setPick(null);
  },

  /** Post a single comment — on lines, or on a whole file — at the commit
   *  the page shows, apart from the review (GitHub's "Add single comment").
   *  It shows at once as the reader's, as it will stand, so the host's
   *  answer (read again) takes its place unseen, or a refusal takes it away. */
  comment: action(function* (at: CommentSpot, body: string): Generator<Promise<unknown>, HostWrite, unknown> {
    const commit = diffNow.commit();
    if (!commit) return { error: "The page does not know which commit its diff is." } as HostWrite;
    const me: HostUser | null | undefined = hostNow.host()?.viewer;
    const mine: LineComment = { id: `pending-${Date.now()}`, author: me ?? { login: "you" }, body, ...at, url: "", at: new Date().toISOString() };
    setComments((current) => [...current, mine]);
    const said = (yield sendComment(ticketId, at, body, commit, me?.login ?? null)) as HostWrite;
    if ("ok" in said) yield reread(talk, view);
    return said;
  }),

};

/** Keep why each of `ids` could not be taken, and forget it for the rest. */
function note(ids: ReadonlyArray<string>, failed: ReadonlyArray<{ readonly id: string; readonly error: string }>): void {
  setRefusals((previous) => ({ ...Object.fromEntries(Object.entries(previous).filter(([id]) => !ids.includes(id))), ...Object.fromEntries(failed.map((failure) => [failure.id, failure.error])) }));
}

/** Whether the diff shows where a comment's thread sits: its file, for one
 *  on the whole file; else its line — a removed line on the old side, any
 *  other on the new. */
function shown(draft: DraftView): boolean {
  const hunks = diffNow.hunksOf(draft.file);
  if (draft.subject === "file") return hunks.length > 0;
  return hunks.some((hunk) => hunk.lines.some((line) => (draft.side === "LEFT" ? line.kind === "-" && line.old === draft.line : line.kind !== "-" && line.new === draft.line)));
}
