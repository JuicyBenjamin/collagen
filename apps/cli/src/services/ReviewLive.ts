import { createHash } from "node:crypto";
import { Context, Effect, Layer, Option, Stream, SubscriptionRef } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { focusTab } from "../lib/focusTab";
import { openerOverride, openInBrowser } from "../lib/opener";
import { auditPath, boardPath, canvasPath, mergesPath, pullsPath, ticketPath, type CanvasAt } from "../lib/pageAddress";
import { settingOf } from "../lib/settings";
import { McpInfo } from "./McpInfo";
import { StateStore } from "./StateStore";
import { Rooms } from "./Rooms";
import type { ReviewView } from "@collagen/review-web/data";
import { commitOf, reviewTree } from "./ReviewView";

// The review page, kept current and known about. Each open page holds a
// live server function (review-web src/api.ts, reviewChanges) on the
// instance; its token moves when the review's decisions are revised (the author's agent amends it whenever the code
// moves), when the ticket moves, or when the branch's commit in the
// reader's clone changes — and the page reloads its data in place. The same
// streams tell the instance which reviews have a page open, so `o` (and
// the agent's open-review) can bring that tab forward instead of opening
// another.


export class ReviewPages extends Context.Service<ReviewPages>()("cli/ReviewPages", {
  make: Effect.gen(function* () {
    const mcp = yield* McpInfo;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const store = yield* StateStore;
    const rooms = yield* Rooms;
    const open = new Map<string, number>();
    // reviews whose page this process opened on its own: once each, so a
    // reader who closed it is not handed it again on every read of the decisions
    const started = new Set<string>();
    const isOpen = (id: string): boolean => (open.get(id) ?? 0) > 0;

    /** Open a review's page — the diff read by intent — in the person's
     *  browser: an open one brought forward where the platform allows,
     *  otherwise a new tab (marked to take over from an open one, which
     *  hands it the reader's place). Says what happened, url included, for a
     *  machine with no browser to open. */
    /** One of this instance's pages, by its address under its room (lib/pageAddress). */
    const pageUrl = (path: string) => Effect.map(mcp.awaitUrl, (mcpUrl) => `${mcpUrl.replace(/\/mcp$/, "")}${path}`);
    /** A ticket's page, in the room that holds it; null when no room of theirs does. */
    const ticketUrl = (ticketId: string) =>
      Effect.gen(function* () {
        for (const handle of yield* SubscriptionRef.get(rooms.handles)) if ((yield* SubscriptionRef.get(handle.room.tickets)).has(ticketId)) return yield* pageUrl(ticketPath(handle.id, ticketId));
        return null;
      });
    const launch = (url: string) => openInBrowser(url).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
    /** `view`: a view of the page other than its code, by its address
     *  (`#timeline`) — an open page is taken over at it, not brought forward
     *  as it is. */
    const show = Effect.fn("ReviewPages.show")(function* (ticketId: string, view: ReviewView | null = null) {
      const page = yield* ticketUrl(ticketId);
      if (page === null) return `failed: no ticket ${ticketId} in any room here`;
      const already = isOpen(ticketId);
      if (view === null && already && Option.isNone(yield* openerOverride) && (yield* Effect.promise(() => focusTab(page)))) return `review page brought forward: ${page}`;
      const url = `${page}${view === null ? "" : `#${view}`}`;
      return (yield* launch(already ? `${page}?take${view === null ? "" : `#${view}`}` : url)) ? `review page opened: ${url}` : `review page: ${url} (could not open a browser — paste it into one)`;
    });

    /** Open a room's board in the person's browser: its tickets in to do,
     *  in progress and done, as the terminal's board has them — one epic's,
     *  and only some kinds, when given. */
    const showBoard = Effect.fn("ReviewPages.showBoard")(function* (roomId: string, epic: string | null = null, kinds: ReadonlyArray<string> = []) {
      // by its short id (lib/pageAddress): the full one is the invite, and a url stays in the browser's history
      const view = [...(epic ? [`epic=${epic.slice(0, 8)}`] : []), ...(kinds.length > 0 ? [`kinds=${kinds.join(",")}`] : [])].join("&");
      const url = `${yield* pageUrl(boardPath(roomId))}${view ? `#${view}` : ""}`;
      return (yield* launch(url)) ? `board opened: ${url}` : `board: ${url} (could not open a browser — paste it into one)`;
    });

    return {
      showBoard,
      opened: (id: string) => open.set(id, (open.get(id) ?? 0) + 1),
      closed: (id: string) => {
        const count = (open.get(id) ?? 1) - 1;
        if (count > 0) open.set(id, count);
        else open.delete(id);
      },
      /** Is a page for this review open in a browser right now? */
      isOpen,
      show,
      /** Open an investigation's page (review-web, its ticket's address) in
       *  the person's browser. Says what happened, url included. */
      showInvestigation: Effect.fn("ReviewPages.showInvestigation")(function* (ticketId: string) {
        const url = yield* ticketUrl(ticketId);
        if (url === null) return `failed: no ticket ${ticketId} in any room here`;
        return (yield* launch(url)) ? `investigation page opened: ${url}` : `investigation page: ${url} (could not open a browser — paste it into one)`;
      }),
      /** Open a room's audit page (review-web, /room/<room>/audit) in the
       *  person's browser. Says what happened, url included. */
      showAudit: Effect.fn("ReviewPages.showAudit")(function* (roomId: string) {
        const url = yield* pageUrl(auditPath(roomId));
        return (yield* launch(url)) ? `audit page opened: ${url}` : `audit page: ${url} (could not open a browser — paste it into one)`;
      }),
      /** A room's canvas's address (review-web, /room/<room>/canvas/<canvas>),
       *  for a browser beside an AI's chat to show. */
      canvasUrl: (roomId: string, canvasId: string, at?: CanvasAt) => pageUrl(canvasPath(roomId, canvasId, at)),
      /** Open a room's canvas in the person's browser — just one row, or one
       *  frame of it, when `at` names it. Says what happened, url included. */
      showCanvas: Effect.fn("ReviewPages.showCanvas")(function* (roomId: string, canvasId: string, at?: CanvasAt) {
        const url = yield* pageUrl(canvasPath(roomId, canvasId, at));
        return (yield* launch(url)) ? `canvas opened: ${url}` : `canvas: ${url} (could not open a browser — paste it into one)`;
      }),
      /** Open a project's merges page (review-web,
       *  /room/<room>/merges/<project>) in the person's browser — at one of
       *  its merges, its decisions open, when `at` names it; with no
       *  project, the room's, which goes on to the person's first. Says
       *  what happened, url included. */
      showMerges: Effect.fn("ReviewPages.showMerges")(function* (roomId: string, project?: string, at?: number) {
        const url = yield* pageUrl(mergesPath(roomId, project, at));
        return (yield* launch(url)) ? `merges page opened: ${url}` : `merges page: ${url} (could not open a browser — paste it into one)`;
      }),
      /** Open a project's pull requests page (review-web,
       *  /room/<room>/pulls/<project>) in the person's browser; with no
       *  project, the room's, which goes on to the person's first. Says what
       *  happened, url included. */
      showPulls: Effect.fn("ReviewPages.showPulls")(function* (roomId: string, project?: string) {
        const url = yield* pageUrl(pullsPath(roomId, project));
        return (yield* launch(url)) ? `pull requests page opened: ${url}` : `pull requests page: ${url} (could not open a browser — paste it into one)`;
      }),
      /** The person's agent has started on a review: its page opens, unless
       *  they switched that off, it is open already, or it opened once
       *  before in this run. Null when nothing was opened. */
      started: Effect.fn("ReviewPages.started")(function* (ticketId: string) {
        if (!settingOf(yield* store.get, "openReviewPage") || started.has(ticketId) || isOpen(ticketId)) return null;
        started.add(ticketId);
        return yield* show(ticketId);
      }),
    } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}

/** How often the branch's commit is looked at while a page is open: a local
 *  `git rev-parse`, no network. */
const COMMIT_EVERY = "4 seconds";

/** The review's state as a token for an open page — the decisions' revision,
 *  the ticket as it stands, the branch's commit in the reader's clone, the
 *  comments drafted and said on it —
 *  current first, then each time it moves. While it is read, the review
 *  counts as having a page open (so `o` brings that tab forward). */
export const reviewChanges = (ticketId: string): Stream.Stream<string, never, Rooms | ReviewPages | StateStore> =>
  Stream.unwrap(
    Effect.gen(function* () {
      const rooms = yield* Rooms;
      const pages = yield* ReviewPages;
      const handles = yield* SubscriptionRef.get(rooms.handles);
      let handle: (typeof handles)[number] | undefined;
      for (const candidate of handles) if ((yield* SubscriptionRef.get(candidate.room.tickets)).has(ticketId)) handle = candidate;
      if (!handle) return Stream.empty;
      const { room } = handle;
      const tree = yield* reviewTree(ticketId);
      const store = yield* StateStore;
      const token = Effect.gen(function* () {
        const revised = (yield* SubscriptionRef.get(room.reviews)).find((review) => review.ticketId === ticketId)?.ts ?? 0;
        const ticket = createHash("sha1").update(JSON.stringify((yield* SubscriptionRef.get(room.tickets)).get(ticketId) ?? null)).digest("hex");
        const commit = typeof tree === "string" || !tree.ref ? "" : ((yield* commitOf(tree.projectPath, tree.ref)) ?? "");
        // the comments on it: the drafts waiting here, and what the room said
        const drafts = (yield* store.get).drafts?.[ticketId] ?? [];
        const said = (yield* SubscriptionRef.get(room.comments)).filter((comment) => comment.ticketId === ticketId);
        const talk = createHash("sha1").update(JSON.stringify([drafts.map((draft) => draft.id), said.map((comment) => comment.id)])).digest("hex");
        return `${revised}|${commit}|${ticket}|${talk}`;
      });
      // anything that might have moved it, then the token as it is now —
      // the same token twice says nothing
      const moved: Array<Stream.Stream<unknown>> = [
        SubscriptionRef.changes(room.reviews),
        SubscriptionRef.changes(room.tickets),
        SubscriptionRef.changes(room.comments),
        SubscriptionRef.changes(store.state),
        ...(typeof tree === "string" || !tree.ref ? [] : [Stream.tick(COMMIT_EVERY)]),
      ];
      pages.opened(ticketId);
      return Stream.mergeAll(moved, { concurrency: "unbounded" }).pipe(
        Stream.mapEffect(() => token),
        Stream.changes,
        Stream.ensuring(Effect.sync(() => pages.closed(ticketId))),
      );
    }),
  );
