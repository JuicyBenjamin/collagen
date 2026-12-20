import { Canvases } from "./Canvases";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Fiber, Layer, Schema, Stream, SubscriptionRef } from "effect";
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http";
import type { ReviewBackend } from "@collagen/review-web/backend";
import type { ChatSelection, CommentSpot, TicketNext } from "@collagen/review-web/data";
import { Assistant, heldBy, type ViewedMark } from "@collagen/p2p";
import { runningOn } from "../lib/running";
import { nextStepOf } from "../lib/nextStep";
import type { Harnesses } from "./Harness";
import { reviewChanges, ReviewPages } from "./ReviewLive";
import { codePathOk, ReviewTypes, toolNamed } from "./ReviewTypes";
import { commitOk, hostView, localHost, projectNameOk, reviewData, reviewHead, sinceViewed, ticketIdOk, treePathOk, webRoot, wholeFile } from "./ReviewView";
import { acceptDrafts, addToReview, dropDrafts, editDraft, keepDrafts, sayComment, submitReview, talkView } from "./ReviewTalk";
import { boardChanges, boardData, boardKindsOk, shortIdOk } from "./BoardView";
import { IdentityService } from "./Identity";
import { MergeHistory } from "./MergeHistory";
import { PullRequests } from "./PullRequests";
import { answerQuestion, investigationView } from "./InvestigationView";
import { finalSettersOf, setFinal } from "../lib/canvasFinal";

/** A canvas's id, as Canvases makes them. */
const canvasIdOk = (id: unknown): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/.test(id);
import { auditView } from "./AuditView";
import { Jobs } from "./Jobs";
import { closeParent, closeReview, mergeView, parentsView, setMerge, takeReview } from "./ReviewFinish";
import { Outbox } from "./Outbox";
import { ReviewChat } from "./ReviewChat";
import { ReviewQuestions, VISUAL_ASK } from "./ReviewQuestions";
import { Rooms, type RoomHandle } from "./Rooms";
import { StateStore } from "./StateStore";
import { checkedThemes } from "@collagen/review-web/themeData";
import { ASSISTANT_NAME, settingOf, withAssistant } from "../lib/settings";
import { marksOf, withViewed } from "../lib/viewedMarks";

// The review page talks to this instance through Solid's server functions
// (apps/review-web src/api.ts) — no routes of its own. The page's build
// emits a server bundle (dist/server/entry.js): Solid's handler, the
// functions it can call, and a hook to provide what they run on. Here the
// instance loads it, provides that backend from its own services, and
// mounts the handler under /_server, as Solid lays it out. Everything a function is asked
// arrives from a browser, so every argument is checked here before anything
// is done with it; the handler itself refuses cross-origin calls, and only
// this machine's own browser reaches it at all (localHost).

interface ServerEntry {
  readonly handleServerFunctionRequest: (request: Request) => Promise<Response>;
  readonly provideBackend: (impl: ReviewBackend["Service"]) => void;
}

const lineOk = (line: unknown, col: unknown): boolean => Number.isInteger(line) && (line as number) > 0 && Number.isInteger(col) && (col as number) >= 0;
const bad = { error: "bad request" } as const;
/** What a review can say, and how long anything written to a host may be (GitHub's own limit). */
const verdictOk = (verdict: unknown): verdict is "comment" | "approve" | "request-changes" => verdict === "comment" || verdict === "approve" || verdict === "request-changes";
const bodyOk = (body: unknown): body is string => typeof body === "string" && body.length <= 65_536;
const sideOk = (side: unknown): side is "LEFT" | "RIGHT" => side === "LEFT" || side === "RIGHT";
/** A comment's place, as the page names it — read whole, once: a whole
 *  file, or lines of one; null when it is neither. */
const spotRead = (spot: unknown): CommentSpot | null => {
  if (typeof spot !== "object" || spot === null) return null;
  const place = spot as { subject?: unknown; file?: unknown; line?: unknown; side?: unknown; startLine?: unknown; startSide?: unknown };
  if (typeof place.file !== "string" || !treePathOk(place.file)) return null;
  if (place.subject === "file") return { subject: "file", file: place.file };
  if (place.subject !== undefined || !lineOk(place.line, 0) || !sideOk(place.side)) return null;
  const start = place.startLine === undefined && place.startSide === undefined ? null : { line: place.startLine, side: place.startSide };
  if (!startOk(start, place.line as number, place.side)) return null;
  return { file: place.file, line: place.line as number, side: place.side, ...(start ? { startLine: start.line, startSide: start.side } : {}) };
};
/** A comment the page sends: its place, words and commit, checked. */
const commentOk = (ticketId: unknown, body: unknown, commit: unknown): boolean => ticketIdOk(ticketId as string) && bodyOk(body) && commitOk(commit as string);
/** Drafts named by id — or null, all of them. */
/** A decision's or a fork's id, as a review names them — or none. */
const forkOfOk = (forkOf: unknown): forkOf is string | null => forkOf === null || (typeof forkOf === "string" && /^[\w-]{1,64}$/.test(forkOf));
const idsOk = (ids: unknown): ids is ReadonlyArray<string> | null => ids === null || (Array.isArray(ids) && ids.length <= 500 && ids.every((id) => typeof id === "string" && /^[0-9a-f-]{1,64}$/.test(id)));
/** A draft's words as the reader edited them, by its id. */
const editsOk = (edits: unknown): edits is Readonly<Record<string, string>> =>
  typeof edits === "object" && edits !== null && !Array.isArray(edits) && Object.entries(edits).length <= 500 && Object.entries(edits).every(([draftId, body]) => /^[0-9a-f-]{1,64}$/.test(draftId) && bodyOk(body));
/** Where a block of lines starts: none (one line), or a line on a side —
 *  before the last one when both are on the same side, as GitHub asks. */
const startOk = (start: unknown, line: number, side: "LEFT" | "RIGHT"): start is { readonly line: number; readonly side: "LEFT" | "RIGHT" } | null => {
  if (start === null) return true;
  if (typeof start !== "object" || start === undefined) return false;
  const place = start as { line?: unknown; side?: unknown };
  return lineOk(place.line, 0) && sideOk(place.side) && (place.side !== side || (place.line as number) < line);
};

/** The login the page shows signed in: none, or a GitHub login. */
const shownOk = (login: unknown): login is string | null => login === null || (typeof login === "string" && /^[A-Za-z0-9-]{1,39}$/.test(login));

/** A finish from the page: its id, and the pending comments it saw. */
const finishOk = (finish: unknown): finish is { readonly id: string; readonly pending: ReadonlyArray<string> } => {
  if (typeof finish !== "object" || finish === null) return false;
  const { id, pending } = finish as { id?: unknown; pending?: unknown };
  return typeof id === "string" && /^[0-9a-f-]{8,64}$/.test(id) && Array.isArray(pending) && idsOk(pending);
};

/** A viewed mark from the page: a real fingerprint (never empty: it would
 *  always read as changed), and the commit it was made at, when known. */
const markOk = (mark: unknown): mark is ViewedMark => {
  if (typeof mark !== "object" || mark === null) return false;
  const given = mark as Record<string, unknown>;
  const changes = given["fp"];
  const commit = given["at"];
  return typeof changes === "string" && /^[0-9a-z]{1,16}$/.test(changes) && (commit === undefined || (typeof commit === "string" && commitOk(commit)));
};

/** How many merges the page shows: a whole count. */
const mergesShownOk = (count: unknown): count is number => Number.isInteger(count) && (count as number) >= 1 && (count as number) <= 100_000;
/** A line by its side, as the page names it. */
const sideLineOk = (sideLine: unknown): boolean => typeof sideLine === "object" && sideLine !== null && lineOk((sideLine as { line?: unknown }).line, 0) && sideOk((sideLine as { side?: unknown }).side);
/** A question to the reader's AI: some words, not a book. */
const questionOk = (question: unknown): question is string => typeof question === "string" && question.trim().length > 0 && question.length <= 8_000;
/** Lines selected to ask about — or none: one file, its lines as the diff shows them. */
const selectionOk = (selection: unknown): selection is ChatSelection | null => {
  if (selection === null) return true;
  if (typeof selection !== "object" || selection === undefined) return false;
  const { file, from, to, text } = selection as { file?: unknown; from?: unknown; to?: unknown; text?: unknown };
  return typeof file === "string" && treePathOk(file) && sideLineOk(from) && sideLineOk(to) && typeof text === "string" && text.length <= 50_000;
};

/** What a ticket waits on — the jobs running on it, the person's own and
 *  those its room's peers share, and who it waits on next — now, then
 *  whenever a job starts, moves or ends, a peer comes or goes, or the ticket moves. */
const nextChanges = (ticketId: string): Stream.Stream<TicketNext, never, Rooms | Jobs | IdentityService> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const rooms = yield* Rooms;
      const jobs = yield* Jobs;
      const { identity } = yield* IdentityService;
      let holder: RoomHandle | undefined;
      for (const handle of yield* SubscriptionRef.get(rooms.handles)) if ((yield* SubscriptionRef.get(handle.room.tickets)).has(ticketId)) holder = handle;
      if (!holder) return Stream.succeed<TicketNext>({ running: [], next: null });
      const room = holder.room;
      return Stream.zipLatest(Stream.zipLatest(SubscriptionRef.changes(jobs.views), SubscriptionRef.changes(room.roster)), Stream.zipLatest(SubscriptionRef.changes(room.tickets), SubscriptionRef.changes(room.members))).pipe(
        Stream.map(([[views, peers], [all, members]]): TicketNext => {
          const ticket = all.get(ticketId);
          const nameOf = (key: string) => (key === identity.pubkey ? "you" : (peers.find((peer) => peer.key === key)?.name ?? members.find((member) => member.key === key)?.name ?? key.slice(0, 8)));
          const awaiting = peers.flatMap((peer) => (peer.awaiting ?? []).filter((ask) => ask.ticketId === ticketId).map((ask) => ({ who: peer.name, what: ask.what })));
          return { running: runningOn(ticketId, views, peers), next: ticket ? nextStepOf(ticket, all, heldBy(ticket, all, identity.pubkey), awaiting, nameOf) : null };
        }),
        Stream.changesWith((before, after) => JSON.stringify(before) === JSON.stringify(after)),
      );
    }),
  );

/** The backend, on this instance's services. `definitions`: what each of
 *  collagen's tool definitions weighs, for the audit. */
const backend = (definitions: ReadonlyArray<{ readonly name: string; readonly chars: number }>) => Effect.gen(function* () {
  const context = yield* Effect.context<Rooms | StateStore | ReviewTypes | ReviewPages | IdentityService | Outbox | Harnesses | Jobs | Canvases>();
  const types = yield* ReviewTypes;
  const history = yield* MergeHistory;
  const openPulls = yield* PullRequests;
  const store = yield* StateStore;
  const on = <A, E>(effect: Effect.Effect<A, E, Rooms | StateStore | ReviewTypes | ReviewPages | IdentityService | Outbox | Harnesses | Jobs | Canvases>) => effect.pipe(Effect.provideContext(context), Effect.orDie);
  const chat = yield* ReviewChat;
  const questions = yield* ReviewQuestions;
  /** Ask a review's author for its Visual, from its empty tab: the reader's word, as ask-author visual. */
  const askVisual = (ticketId: string) =>
    Effect.gen(function* () {
      const handles = yield* SubscriptionRef.get((yield* Rooms).handles);
      let roomId: string | undefined;
      for (const handle of handles) if ((yield* SubscriptionRef.get(handle.room.tickets)).has(ticketId)) roomId = handle.id;
      if (!roomId) return { error: "no such review" };
      const said = yield* questions.ask(roomId, { ticketId, question: VISUAL_ASK, visual: true });
      return said.startsWith("failed") ? { error: said.replace(/^failed: /, "") } : { ok: true as const };
    });
  return {
    askVisual: (ticketId) => (ticketIdOk(ticketId) ? on(askVisual(ticketId)) : Effect.succeed({ error: "bad request" })),
    head: (ticketId) => (ticketIdOk(ticketId) ? on(reviewHead(ticketId)) : Effect.succeed(null)),
    data: (ticketId) => (ticketIdOk(ticketId) ? on(reviewData(ticketId)) : Effect.succeed(null)),
    changes: (ticketId) => (ticketIdOk(ticketId) ? reviewChanges(ticketId).pipe(Stream.provideContext(context)) : Stream.empty),
    themes: SubscriptionRef.changes(store.state).pipe(
      Stream.map((state) => state.themes ?? null),
      Stream.changesWith((before, after) => JSON.stringify(before) === JSON.stringify(after)),
    ),
    viewed: (ticketId) =>
      ticketIdOk(ticketId)
        ? SubscriptionRef.changes(store.state).pipe(
            Stream.map((state) => marksOf(state, ticketId)),
            Stream.changesWith((before, after) => JSON.stringify(before) === JSON.stringify(after)),
          )
        : Stream.make({}),
    setViewed: (ticketId, file, mark) =>
      ticketIdOk(ticketId) && treePathOk(file) && (mark === null || markOk(mark))
        ? store.update((state) => withViewed(state, ticketId, file, mark)).pipe(Effect.andThen(store.get), Effect.map((state) => marksOf(state, ticketId)))
        : store.get.pipe(Effect.map((state) => (ticketIdOk(ticketId) ? marksOf(state, ticketId) : {}))),
    pageSettings: SubscriptionRef.changes(store.state).pipe(
      Stream.map((state) => ({ progressBar: settingOf(state, "progressBar"), assistant: state.assistant ? { id: state.assistant, name: ASSISTANT_NAME[state.assistant] } : null })),
      Stream.changesWith((before, after) => before.progressBar === after.progressBar && before.assistant?.id === after.assistant?.id),
    ),
    setAssistant: (given) => (given === null || Schema.is(Assistant)(given) ? store.update((state) => withAssistant(state, given)) : Effect.void),
    saveThemes: (given) => store.update((state) => ({ ...state, themes: checkedThemes(given) })).pipe(Effect.andThen(store.get), Effect.map((state) => state.themes ?? checkedThemes(null))),
    hover: (ticketId, file, line, col, commit) => (ticketIdOk(ticketId) && codePathOk(file) && lineOk(line, col) && commitOk(commit) ? on(types.hover(ticketId, file, line, col, commit)) : Effect.succeed(bad)),
    definition: (ticketId, file, line, col, commit) => (ticketIdOk(ticketId) && codePathOk(file) && lineOk(line, col) && commitOk(commit) ? on(types.definition(ticketId, file, line, col, commit)) : Effect.succeed(bad)),
    warm: (ticketId, tool, commit) => (ticketIdOk(ticketId) && toolNamed(tool) && commitOk(commit) ? on(types.warm(ticketId, tool, commit)) : Effect.void),
    tool: (tool) => (toolNamed(tool) ? types.watchTool(tool) : Stream.empty),
    install: (tool) => (toolNamed(tool) ? types.startInstall(tool) : Effect.succeed(null)),
    wholeFile: (ticketId, file, commit) => (ticketIdOk(ticketId) && treePathOk(file) && commitOk(commit) ? on(wholeFile(ticketId, file, commit)) : Effect.succeed(bad)),
    since: (ticketId, file, from, to) => (ticketIdOk(ticketId) && treePathOk(file) && commitOk(from) && commitOk(to) ? on(sinceViewed(ticketId, file, from, to)) : Effect.succeed(bad)),
    host: (ticketId) => (ticketIdOk(ticketId) ? on(hostView(ticketId)) : Effect.succeed({ none: "bad request", stack: null })),
    submit: (ticketId, verdict, body, commit, shownAs, seen) =>
      ticketIdOk(ticketId) && verdictOk(verdict) && bodyOk(body) && (commit === null || commitOk(commit)) && shownOk(shownAs) && finishOk(seen)
        ? on(submitReview(ticketId, verdict, body, commit, shownAs, { id: seen.id, pending: seen.pending }))
        : Effect.succeed(bad),
    comment: (ticketId, given, body, commit, shownAs) => {
      const spot = spotRead(given);
      return spot && commentOk(ticketId, body, commit) && shownOk(shownAs) ? on(sayComment(ticketId, spot, commit, body, shownAs)) : Effect.succeed(bad);
    },
    addToReview: (ticketId, given, body, commit, forkOf) => {
      const spot = spotRead(given);
      return spot && commentOk(ticketId, body, commit) && forkOfOk(forkOf) ? on(addToReview(ticketId, spot, commit, body, forkOf)) : Effect.succeed(bad);
    },
    talk: (ticketId) => (ticketIdOk(ticketId) ? on(talkView(ticketId)) : Effect.succeed({ drafts: [], pending: [], said: [] })),
    accept: (ticketId, ids, edits) => (ticketIdOk(ticketId) && idsOk(ids) && editsOk(edits) ? on(acceptDrafts(ticketId, ids, edits)) : Effect.succeed({ done: 0, failed: [{ id: "", error: "bad request" }] })),
    edit: (ticketId, id, body) => (ticketIdOk(ticketId) && idsOk([id]) && bodyOk(body) ? on(editDraft(ticketId, id, body)) : Effect.succeed({ done: 0, failed: [{ id: "", error: "bad request" }] })),
    keep: (ticketId, id) => (ticketIdOk(ticketId) && idsOk([id]) ? on(keepDrafts(ticketId, [id])) : Effect.succeed({ done: 0, failed: [{ id: "", error: "bad request" }] })),
    take: (ticketId, findings, failed, comment) =>
      ticketIdOk(ticketId) && bodyOk(findings) && typeof failed === "boolean" && typeof comment === "boolean" ? on(takeReview(ticketId, findings, failed, comment)) : Effect.succeed(bad),
    parents: (ticketId) => (ticketIdOk(ticketId) ? on(parentsView(ticketId)) : Effect.succeed({ tickets: [], ticked: false })),
    closeParent: (ticketId, parentId) => (ticketIdOk(ticketId) && ticketIdOk(parentId) ? on(closeParent(ticketId, parentId)) : Effect.succeed(bad)),
    mergeView: (ticketId) => (ticketIdOk(ticketId) ? on(mergeView(ticketId)) : Effect.succeed(null)),
    setMerge: (ticketId, level) => (ticketIdOk(ticketId) && (level === null || level === "off" || level === "theirs" || level === "mine" || level === "both") ? on(setMerge(ticketId, level)) : Effect.succeed(null)),
    close: (ticketId, outcome) => (ticketIdOk(ticketId) && (outcome === "done" || outcome === "dropped") ? on(closeReview(ticketId, outcome)) : Effect.succeed(bad)),
    pulls: (roomId, project, fresh) => (ticketIdOk(roomId) && projectNameOk(project) && typeof fresh === "boolean" ? on(openPulls.page(roomId, project, fresh)) : Effect.succeed(null)),
    merges: (roomId, project, shown, fresh) => (ticketIdOk(roomId) && projectNameOk(project) && mergesShownOk(shown) && typeof fresh === "boolean" ? on(history.page(roomId, project, shown, fresh)) : Effect.succeed(null)),
    setFinal: (canvasId, row) => (canvasIdOk(canvasId) && (row === null || (typeof row === "string" && row.length <= 40)) ? on(setFinal(canvasId, row)) : Effect.succeed("failed: bad request")),
    finalSetters: (canvasId) => (canvasIdOk(canvasId) ? finalSettersOf(canvasId).pipe(Stream.provideContext(context)) : Stream.succeed<ReadonlyArray<string>>([])),
    answerQuestion: (ticketId, questionId, answer) =>
      ticketIdOk(ticketId) && typeof questionId === "string" && /^[\w-]{1,64}$/.test(questionId) && (answer === "yes" || answer === "no") ? on(answerQuestion(ticketId, questionId, answer)) : Effect.succeed(bad),
    audit: (roomId, days) => auditView(roomId, days, definitions).pipe(Stream.provideContext(context)),
    investigation: (ticketId) => (ticketIdOk(ticketId) ? investigationView(ticketId).pipe(Stream.provideContext(context)) : Stream.make(null)),
    mergeProjects: (roomId) => (ticketIdOk(roomId) ? on(history.projects(roomId)) : Effect.succeed(null)),
    chat: (ticketId) => (ticketIdOk(ticketId) ? chat.view(ticketId) : Stream.empty),
    next: (ticketId) => (ticketIdOk(ticketId) ? nextChanges(ticketId).pipe(Stream.provideContext(context)) : Stream.empty),
    ask: (ticketId, question, selection, commit) =>
      ticketIdOk(ticketId) && questionOk(question) && selectionOk(selection) && (commit === null || commitOk(commit)) ? on(chat.ask(ticketId, question.trim(), selection, commit)) : Effect.succeed({ error: "bad request" }),
    stopAnswer: (ticketId) => (ticketIdOk(ticketId) ? chat.stop(ticketId) : Effect.void),
    forward: (ticketId, turnId) => (ticketIdOk(ticketId) && typeof turnId === "string" && /^[\w-]{1,64}$/.test(turnId) ? on(chat.forward(ticketId, turnId)) : Effect.succeed({ error: "bad request" })),
    instead: (ticketId, turnId, mode) =>
      ticketIdOk(ticketId) && typeof turnId === "string" && /^[\w-]{1,80}$/.test(turnId) && (mode === "assume" || mode === "critique") ? on(chat.instead(ticketId, turnId, mode)) : Effect.succeed({ error: "bad request" }),
    newChat: (ticketId) => (ticketIdOk(ticketId) ? chat.clear(ticketId) : Effect.void),
    reopenChat: (ticketId, chatId) => (ticketIdOk(ticketId) ? chat.reopen(ticketId, chatId).pipe(Effect.asVoid) : Effect.void),
    board: (roomId, epic = null, allDone = false, kinds = []) =>
      shortIdOk(roomId) && (epic === null || ticketIdOk(epic)) && typeof allDone === "boolean" && boardKindsOk(kinds) ? on(boardData(roomId, epic, allDone, kinds)) : Effect.succeed(null),
    boardChanges: (roomId) => (shortIdOk(roomId) ? boardChanges(roomId).pipe(Stream.provideContext(context)) : Stream.empty),
    drop: (ticketId, ids, kind) => (ticketIdOk(ticketId) && idsOk(ids) && (kind === "ai" || kind === "pending") ? on(dropDrafts(ticketId, ids, kind)) : Effect.succeed(0)),
  } satisfies ReviewBackend["Service"];
});

/** The page's server bundle, given its backend: loaded when a call first
 *  needs it, and again when the page is rebuilt (its file's time moved) —
 *  so a build while collagen runs, or collagen started before one, never
 *  leaves the page without its functions. Null while it is not built. */
const bundle = (impl: ReviewBackend["Service"]) => {
  let current: { readonly at: number; readonly entry: ServerEntry } | null = null;
  return Effect.gen(function* () {
    const root = webRoot();
    const path = root ? join(root, "server", "entry.js") : null;
    if (!path || !existsSync(path)) return null;
    const at = statSync(path).mtimeMs;
    if (current?.at !== at) {
      const entry = yield* Effect.promise(() => import(`${pathToFileURL(path).href}?at=${at}`) as Promise<ServerEntry>);
      entry.provideBackend(impl);
      current = { at, entry };
    }
    return current.entry;
  });
};

const handle = (load: Effect.Effect<ServerEntry | null>) => (request: HttpServerRequest.HttpServerRequest) =>
  Effect.gen(function* () {
    if (!localHost(request.headers["host"])) return HttpServerResponse.text("forbidden", { status: 403 });
    const entry = yield* load;
    if (!entry) return HttpServerResponse.text("the review page is not built: pnpm --filter @collagen/review-web build", { status: 503 });
    const web = yield* HttpServerRequest.toWeb(request);
    return HttpServerResponse.fromWeb(yield* Effect.promise(() => entry.handleServerFunctionRequest(web)));
  }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.text("bad request", { status: 400 }))));

/** What a page asks its live socket for: a stream opened under its own id,
 *  or one it no longer needs. */
type LiveAsk = { readonly open: string; readonly topic: "changes" | "tool" | "themes" | "settings" | "viewed" | "investigation" | "audit" | "chat" | "next" | "board" | "final"; readonly subject: string } | { readonly close: string };
/** An audit's subject, "<roomId>:<days>", read once: a room, and 1 to 365 days. */
const auditOf = (impl: ReviewBackend["Service"], subject: string): Stream.Stream<unknown> => {
  const [roomId, days] = subject.split(":");
  const count = Number(days);
  return ticketIdOk(roomId) && Number.isInteger(count) && count >= 1 && count <= 365 ? impl.audit(roomId!, count) : Stream.make(null);
};
const liveIdOk = (id: unknown): id is string => typeof id === "string" && /^[\w-]{1,32}$/.test(id);
const liveAskOf = (text: string): LiveAsk | null => {
  try {
    const ask = JSON.parse(text) as Record<string, unknown>;
    if (liveIdOk(ask["close"])) return { close: ask["close"] };
    if (liveIdOk(ask["open"]) && (ask["topic"] === "changes" || ask["topic"] === "tool" || ask["topic"] === "themes" || ask["topic"] === "settings" || ask["topic"] === "viewed" || ask["topic"] === "chat" || ask["topic"] === "next" || ask["topic"] === "board" || ask["topic"] === "investigation" || ask["topic"] === "audit" || ask["topic"] === "final") && typeof ask["subject"] === "string") return { open: ask["open"], topic: ask["topic"], subject: ask["subject"] };
  } catch {
    // not one: ignored
  }
  return null;
};

/** A page's live updates, every one of them on one WebSocket. A browser lets
 *  a page hold only six connections to a host, and a stream held open on
 *  each would take them all with a few tabs; a WebSocket is not counted
 *  against them, so the page's reads and a reload always get through. A
 *  WebSocket is not held to the same-origin rule either: only a page served
 *  from here — its Origin this very host — may open one. */
const liveSocket = (impl: ReviewBackend["Service"]) => (request: HttpServerRequest.HttpServerRequest) =>
  Effect.gen(function* () {
    const host = request.headers["host"];
    if (!localHost(host) || request.headers["origin"] !== `http://${host}`) return HttpServerResponse.text("forbidden", { status: 403 });
    const socket = yield* request.upgrade;
    const write = (yield* socket.writer).write;
    const reader = yield* socket.reader;
    const running = new Map<string, Fiber.Fiber<void>>();
    const stop = (id: string) => {
      const fiber = running.get(id);
      running.delete(id);
      return fiber ? Fiber.interrupt(fiber) : Effect.void;
    };
    // each message read, until the page goes
    yield* Effect.gen(function* () {
      for (;;) {
        for (const message of yield* reader.pull) {
          const ask = liveAskOf(typeof message === "string" ? message : new TextDecoder().decode(message));
          if (ask === null) continue;
          if ("close" in ask) {
            yield* stop(ask.close);
            continue;
          }
          yield* stop(ask.open);
          const values: Stream.Stream<unknown> =
            ask.topic === "changes" ? impl.changes(ask.subject) : ask.topic === "chat" ? impl.chat(ask.subject) : ask.topic === "next" ? impl.next(ask.subject) : ask.topic === "board" ? impl.boardChanges(ask.subject) : ask.topic === "investigation" ? impl.investigation(ask.subject) : ask.topic === "final" ? impl.finalSetters(ask.subject) : ask.topic === "audit" ? auditOf(impl, ask.subject) : ask.topic === "themes" ? impl.themes : ask.topic === "settings" ? impl.pageSettings : ask.topic === "viewed" ? impl.viewed(ask.subject) : impl.tool(ask.subject as Parameters<typeof impl.tool>[0]);
          const fiber = yield* values.pipe(
            Stream.runForEach((value) => write(JSON.stringify({ id: ask.open, value }))),
            // its stream ended: the page is told, to open it again
            Effect.andThen(write(JSON.stringify({ id: ask.open, end: true }))),
            Effect.ignore,
            Effect.forkChild,
          );
          running.set(ask.open, fiber);
        }
      }
    }).pipe(Effect.ignore);
    yield* Effect.forEach([...running.keys()], stop, { discard: true });
    return HttpServerResponse.empty();
  }).pipe(
    Effect.scoped,
    Effect.catch(() => Effect.succeed(HttpServerResponse.text("bad request", { status: 400 }))),
  );

export const ReviewServerRoutes = (definitions: ReadonlyArray<{ readonly name: string; readonly chars: number }>) => Layer.unwrap(
  Effect.gen(function* () {
    const impl = yield* backend(definitions);
    const load = bundle(impl);
    // the wildcard takes the endpoint itself too (POSTed calls) and what
    // is under it (a GET's /<id>, a live call's /live/<id>)
    return Layer.mergeAll(HttpRouter.add("*", "/_server/*", handle(load)), HttpRouter.add("GET", "/_live", liveSocket(impl)));
  }),
);
