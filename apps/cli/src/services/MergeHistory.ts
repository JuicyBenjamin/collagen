import { Context, Effect, Layer, Option, Stream, SubscriptionRef } from "effect";
import { epicOf, isClosed, ticketName, visibleTo, type Project, type ReviewComment, type ReviewContext, type Ticket } from "@collagen/p2p";
import type { MergeEntry, MergeHistory as MergeHistoryData, MergeProjects, ProjectHistory } from "@collagen/review-web/data";
import { defaultBranchOf, repoWebUrl } from "../lib/gitInfo";
import { latestMerges, type MergesPage } from "../lib/github";
import { lineage, reviewedCode, ticketsOfMerges, decisionsOpen } from "../lib/mergeTickets";
import { inProjectOrder, projectOrderOf } from "../lib/projectOrder";
import { IdentityService } from "./Identity";
import { hostOf, type HostCliMissing, type HostMerge, type HostRefused, type RepoHost } from "./RepoHost";
import { sameName } from "../lib/names";
import { Rooms, type RoomHandle } from "./Rooms";
import { StateStore } from "./StateStore";

// What was merged into a room's projects: the TUI's merges tab and the
// merges page (review-web, /room/<room>/merges/<project>) read the same, one
// project at a time — the one whose tab is open, the one the page is of.
// Both show a page of merges and more as the reader scrolls on; the host's
// pages read so far are kept, so scrolling on reads only the pages past
// them, and a refresh starts over.

/** Merges shown at first, and how many more each time the reader nears the end. */
export const MERGES_PAGE = 50;

/** What was merged into one of your projects' default branch, the latest
 *  first, as its host says, and whether there are more past them — or why
 *  that cannot be read. */
export type ProjectMerges = { readonly project: string } & (
  | { readonly repo: string; readonly base: string; readonly merges: ReadonlyArray<HostMerge>; readonly more: boolean }
  | { readonly none: string }
);

/** How many merges to show of each project, by its name; MERGES_PAGE of one not named. */
type Shown = Readonly<Record<string, number>>;

/** The merges tab's room: how many of each project it shows, and how many times it was refreshed. */
interface View {
  readonly shown: Shown;
  readonly refreshed: number;
}

/** A project's merges, each with the tickets it came from — or why its
 *  merges cannot be read. */
export type ProjectTimeline = { readonly project: string } & (
  | { readonly base: string; readonly merges: ReadonlyArray<{ readonly merge: HostMerge; readonly tickets: ReadonlyArray<Ticket> }>; readonly more: boolean }
  | { readonly none: string }
);

/** A project's merges read, each with the room's tickets it came from that
 *  `me` may see (lib/mergeTickets) and those they grew from, what each grew
 *  from first. */
export const timelineOf = (
  project: ProjectMerges,
  tickets: ReadonlyMap<string, Ticket>,
  reviews: ReadonlyArray<ReviewContext>,
  comments: ReadonlyArray<ReviewComment>,
  me: string,
): ProjectTimeline => {
  if ("none" in project) return project;
  const host = hostOf(project.repo);
  const code = host ? reviewedCode(project.project, tickets, reviews, comments, me, host) : [];
  return {
    project: project.project,
    base: project.base,
    more: project.more,
    merges: ticketsOfMerges(project.merges, code).map(({ merge, tickets: ids }) => ({ merge, tickets: lineage(ids, tickets, me) })),
  };
};

/** Who a key is in a room, as the TUI names them: "you", a peer's name, a
 *  member's, else the key's start. */
export const namesIn = (room: RoomHandle["room"], me: string) =>
  Effect.gen(function* () {
    const peers = yield* SubscriptionRef.get(room.roster);
    const members = yield* SubscriptionRef.get(room.members);
    return (key: string): string =>
      key === me ? "self" : (peers.find((peer) => peer.key === key)?.name ?? members.find((member) => member.key === key)?.name ?? key.slice(0, 8));
  });

export class MergeHistory extends Context.Service<MergeHistory>()("cli/MergeHistory", {
  make: Effect.gen(function* () {
    const store = yield* StateStore;
    const rooms = yield* Rooms;
    const { identity } = yield* IdentityService;
    // the host's pages read of each repository's branch, until a refresh
    const pages = new Map<string, ReadonlyArray<MergesPage>>();
    const views = new Map<string, SubscriptionRef.SubscriptionRef<View>>();

    /** The pages of `key` read until its latest `want` merges are certain. */
    const readTo = (key: string, host: RepoHost, repo: string, base: string, want: number): Effect.Effect<ReadonlyArray<MergesPage>, HostCliMissing | HostRefused> =>
      Effect.suspend(() => {
        const read = pages.get(key) ?? [];
        if (read.length > 0 && latestMerges(read, want).done) return Effect.succeed(read);
        return host.mergesPage(repo, base, read.at(-1)?.next ?? null).pipe(
          Effect.tap((page) => Effect.sync(() => pages.set(key, [...read, page]))),
          Effect.flatMap(() => readTo(key, host, repo, base, want)),
        );
      });

    /** A project's latest `want` merges — read again from its first page when `fresh`. */
    const projectMerges = (project: Project, want: number, fresh = false): Effect.Effect<ProjectMerges> =>
      Effect.gen(function* () {
        const repo = repoWebUrl(project.path);
        if (!repo) return { project: project.name, none: "no remote" };
        const host = hostOf(repo);
        if (!host) return { project: project.name, none: "host not supported" };
        const base = defaultBranchOf(project.path);
        if (!base) return { project: project.name, none: "no default branch" };
        if (fresh) pages.delete(`${repo} ${base}`);
        return yield* readTo(`${repo} ${base}`, host, repo, base, want).pipe(
          Effect.map((read): ProjectMerges => ({ project: project.name, repo, base, ...latestMerges(read, want) })),
          Effect.catchTags({
            HostCliMissing: () => Effect.succeed({ project: project.name, none: "install gh and run gh auth login" }),
            HostRefused: (error) => Effect.succeed({ project: project.name, none: error.reason }),
          }),
        );
      });

    /** A room's projects held here, in the person's order, by name. */
    const heldNames = (roomId: string) =>
      Effect.map(store.get, (state) => inProjectOrder(state.rooms[roomId] ?? [], (project) => project.name, projectOrderOf(state, roomId)).map((project) => project.name));

    const roomOf = (roomId: string) => Effect.map(SubscriptionRef.get(rooms.handles), (handles) => handles.find((candidate) => candidate.id === roomId));

    /** One of a room's projects held here, by its name, with its merges. */
    const heldMerges = (roomId: string, name: string, want: number, fresh: boolean): Effect.Effect<ProjectMerges> =>
      Effect.flatMap(store.get, (state) => {
        const project = (state.rooms[roomId] ?? []).find((held) => sameName(held.name, name));
        return project ? projectMerges(project, want, fresh) : Effect.succeed({ project: name, none: "not here" });
      });

    const viewOf = (roomId: string) =>
      Effect.suspend(() => {
        const known = views.get(roomId);
        if (known) return Effect.succeed(known);
        return SubscriptionRef.make<View>({ shown: {}, refreshed: 0 }).pipe(Effect.tap((ref) => Effect.sync(() => views.set(roomId, ref))));
      });

    return {
      /** A project's latest `want` merges, read from its host (code-decisions). */
      projectMerges,
      /** The merges tab's open project: its merges, read when its tab is
       *  opened, again as the reader scrolls on (more), and from scratch on
       *  a refresh — null while it is. */
      view: (roomId: string, project: string): Stream.Stream<ProjectMerges | null> =>
        Stream.unwrap(
          Effect.map(viewOf(roomId), (ref) =>
            SubscriptionRef.changes(ref).pipe(
              Stream.map((current) => ({ want: current.shown[project] ?? MERGES_PAGE, refreshed: current.refreshed })),
              Stream.changesWith((before, after) => before.want === after.want && before.refreshed === after.refreshed),
              Stream.zipWithPrevious,
              Stream.switchMap(([before, current]) => {
                // the tab opened: what was merged since is read too
                if (Option.isNone(before)) return Stream.concat(Stream.succeed(null), Stream.fromEffect(heldMerges(roomId, project, current.want, true)));
                const read = Stream.fromEffect(heldMerges(roomId, project, current.want, false));
                return before.value.refreshed !== current.refreshed ? Stream.concat(Stream.succeed(null), read) : read;
              }),
            ),
          ),
        ),
      /** The reader nears the end of a project's `count` merges: show more. */
      more: (roomId: string, project: string, count: number) =>
        Effect.flatMap(viewOf(roomId), (ref) =>
          SubscriptionRef.updateSome(ref, (current) =>
            (current.shown[project] ?? MERGES_PAGE) < count + MERGES_PAGE ? Option.some({ ...current, shown: { ...current.shown, [project]: count + MERGES_PAGE } }) : Option.none(),
          ),
        ),
      /** Forget what was read, and start the room over from its first page. */
      refresh: (roomId: string) =>
        Effect.flatMap(viewOf(roomId), (ref) =>
          Effect.andThen(
            Effect.sync(() => pages.clear()),
            SubscriptionRef.update(ref, (current) => ({ shown: {}, refreshed: current.refreshed + 1 })),
          ),
        ),
      /** The merges page's data: one of a room's projects, its latest
       *  `shown` merges, named as the TUI names it — from scratch when
       *  `fresh` — and the room's projects held here, for its tabs. The
       *  room is read once the merges are in, so the tickets and their
       *  names are of one moment. Null for a room not open here. */
      page: (roomId: string, project: string, shown: number, fresh: boolean) =>
        Effect.gen(function* () {
          const handle = yield* roomOf(roomId);
          if (!handle) return null;
          const projects = yield* heldNames(roomId);
          const read = yield* heldMerges(roomId, project, shown, fresh);
          const { room } = handle;
          const me = identity.pubkey;
          const tickets = yield* SubscriptionRef.get(room.tickets);
          const reviews = yield* SubscriptionRef.get(room.reviews);
          const reviewOf = new Map(reviews.map((review) => [review.ticketId, review] as const));
          const comments = yield* SubscriptionRef.get(room.comments);
          const name = (yield* SubscriptionRef.get(room.meta)).name;
          const nameFor = yield* namesIn(room, me);
          const timeline = timelineOf(read, tickets, reviews, comments, me);
          const entry = ({ merge, tickets: from }: { readonly merge: HostMerge; readonly tickets: ReadonlyArray<Ticket> }): MergeEntry => ({
            number: merge.number,
            url: merge.url,
            title: merge.title,
            branch: merge.branch,
            at: merge.at,
            epics: [...new Set(from.flatMap((ticket) => epicOf(ticket) ?? []))].flatMap((id) => {
              const epic = tickets.get(id);
              return epic && visibleTo(epic, tickets, me) ? [{ id, name: ticketName(epic) }] : [];
            }),
            tickets: from.map((ticket) => ({
              id: ticket.id,
              name: ticketName(ticket),
              author: nameFor(ticket.createdBy),
              mine: ticket.createdBy === me,
              closed: isClosed(ticket),
              kind: ticket.kind,
              decisions: (decisionsOpen(ticket, me) ? (reviewOf.get(ticket.id)?.decisions ?? []) : []).map((decision) => ({
                title: decision.title ?? decision.what,
                what: decision.what,
                ...(decision.userReason ? { userReason: decision.userReason } : {}),
                ...(decision.agentReason ? { agentReason: decision.agentReason } : {}),
              })),
            })),
          });
          const history: ProjectHistory = "none" in timeline ? timeline : { project: timeline.project, base: timeline.base, more: timeline.more, merges: timeline.merges.map(entry) };
          return { room: name, projects, history, readAt: new Date().toISOString() } satisfies MergeHistoryData;
        }),
      /** A room's projects held here, in the person's order: where its
       *  merges address goes. Null for a room not open here. */
      projects: (roomId: string) =>
        Effect.gen(function* () {
          const handle = yield* roomOf(roomId);
          if (!handle) return null;
          return { room: (yield* SubscriptionRef.get(handle.room.meta)).name, projects: yield* heldNames(roomId) } satisfies MergeProjects;
        }),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
