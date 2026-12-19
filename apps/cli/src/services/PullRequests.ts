import { Context, Effect, Layer, Stream, SubscriptionRef } from "effect";
import { isClosed, ticketName, type ReviewComment, type ReviewContext, type Ticket } from "@collagen/p2p";
import type { ProjectPulls, PullRequests as PullRequestsData, PullTicket } from "@collagen/review-web/data";
import { repoWebUrl } from "../lib/gitInfo";
import { lineage, reviewedCode } from "../lib/mergeTickets";
import { canvasPath } from "../lib/pageAddress";
import { stacksOf, stateOf, ticketsOfPulls } from "../lib/openPulls";
import { sameName } from "../lib/names";
import { MergeHistory } from "./MergeHistory";
import { Canvases } from "./Canvases";
import { IdentityService } from "./Identity";
import { hostOf, type HostOpenPull } from "./RepoHost";
import { Rooms } from "./Rooms";
import { StateStore } from "./StateStore";

// What is open on a room's projects: the TUI's pull requests tab and the
// pull requests page (review-web, /room/<room>/pulls/<project>) read the
// same, one project at a time. Read from the host when the tab or page
// opens, and again when the reader refreshes; kept in between, as the host
// does not push them.

/** A project's open pull requests as its host has them — or why they cannot be read. */
export type ProjectOpen = { readonly project: string } & ({ readonly repo: string; readonly pulls: ReadonlyArray<HostOpenPull> } | { readonly none: string });

const asTicket = (ticket: Ticket): PullTicket => ({ id: ticket.id, name: ticketName(ticket), kind: ticket.kind, closed: isClosed(ticket) });

/** A project's open pull requests in stacks, each with the room's tickets
 *  `me` may see: its parts' reviews, and what they came from. */
export const pullsOf = (
  read: ProjectOpen,
  tickets: ReadonlyMap<string, Ticket>,
  reviews: ReadonlyArray<ReviewContext>,
  comments: ReadonlyArray<ReviewComment>,
  me: string,
): ProjectPulls => {
  if ("none" in read) return read;
  const host = hostOf(read.repo);
  const reviewed = ticketsOfPulls(read.pulls, host ? reviewedCode(read.project, tickets, reviews, comments, me, host) : []);
  return {
    project: read.project,
    stacks: stacksOf(read.pulls).map((stack) => {
      const ids = stack.flatMap((pull) => reviewed.get(pull.number) ?? []);
      return {
        pulls: stack.map((pull) => ({
          number: pull.number,
          url: pull.url,
          title: pull.title || pull.branch,
          branch: pull.branch,
          author: pull.author,
          mine: pull.mine,
          draft: pull.draft,
          asked: pull.asked,
          state: stateOf(pull),
          updated: pull.updated,
          reviews: lineage(reviewed.get(pull.number) ?? [], tickets, me)
            .filter((ticket) => ticket.kind === "review")
            .map(asTicket),
        })),
        chain: lineage(ids, tickets, me)
          .filter((ticket) => ticket.kind !== "review")
          .map(asTicket),
      };
    }),
  };
};

export class PullRequests extends Context.Service<PullRequests>()("cli/PullRequests", {
  make: Effect.gen(function* () {
    const store = yield* StateStore;
    const rooms = yield* Rooms;
    const history = yield* MergeHistory;
    const { identity } = yield* IdentityService;
    const canvases = yield* Canvases;
    // each repository's open pull requests read, until a refresh
    const read = new Map<string, ReadonlyArray<HostOpenPull>>();
    const refreshes = new Map<string, SubscriptionRef.SubscriptionRef<number>>();

    const refreshesOf = (roomId: string) =>
      Effect.suspend(() => {
        const known = refreshes.get(roomId);
        if (known) return Effect.succeed(known);
        return SubscriptionRef.make(0).pipe(Effect.tap((ref) => Effect.sync(() => refreshes.set(roomId, ref))));
      });

    /** One of a room's projects held here, by its name, with its open pull
     *  requests — read again from its host when `fresh`. */
    const projectOpen = (roomId: string, name: string, fresh: boolean): Effect.Effect<ProjectOpen> =>
      Effect.gen(function* () {
        const project = ((yield* store.get).rooms[roomId] ?? []).find((held) => sameName(held.name, name));
        if (!project) return { project: name, none: "not here" };
        const repo = repoWebUrl(project.path);
        if (!repo) return { project: project.name, none: "no remote" };
        const host = hostOf(repo);
        if (!host) return { project: project.name, none: "host not supported" };
        const known = read.get(repo);
        if (known && !fresh) return { project: project.name, repo, pulls: known };
        const viewer = yield* host.viewer;
        return yield* host.openList(repo, "user" in viewer ? viewer.user.login : undefined).pipe(
          Effect.tap((pulls) => Effect.sync(() => read.set(repo, pulls))),
          Effect.map((pulls): ProjectOpen => ({ project: project.name, repo, pulls })),
          Effect.catchTags({
            HostCliMissing: () => Effect.succeed({ project: project.name, none: "install gh and run gh auth login" }),
            HostRefused: (error) => Effect.succeed({ project: project.name, none: error.reason }),
          }),
        );
      });

    return {
      /** The tab's open project: its pull requests, read when the tab is
       *  opened and again on a refresh — null while they are. */
      view: (roomId: string, project: string): Stream.Stream<ProjectOpen | null> =>
        Stream.unwrap(
          Effect.map(refreshesOf(roomId), (ref) =>
            SubscriptionRef.changes(ref).pipe(Stream.switchMap(() => Stream.concat(Stream.succeed(null), Stream.fromEffect(projectOpen(roomId, project, true))))),
          ),
        ),
      /** Read the room's projects' pull requests again. */
      refresh: (roomId: string) => Effect.flatMap(refreshesOf(roomId), (ref) => SubscriptionRef.update(ref, (count) => count + 1)),
      /** The pull requests page's data: one of a room's projects, from
       *  scratch when `fresh`, and the room's projects held here, for its
       *  tabs. The room is read once the pull requests are in, so the
       *  tickets are of one moment. Null for a room not open here. */
      page: (roomId: string, project: string, fresh: boolean) =>
        Effect.gen(function* () {
          const projects = yield* history.projects(roomId);
          const handle = (yield* SubscriptionRef.get(rooms.handles)).find((candidate) => candidate.id === roomId);
          if (!projects || !handle) return null;
          const open = yield* projectOpen(roomId, project, fresh);
          const { room } = handle;
          const tickets = yield* SubscriptionRef.get(room.tickets);
          const reviews = yield* SubscriptionRef.get(room.reviews);
          const comments = yield* SubscriptionRef.get(room.comments);
          const me = identity.pubkey;
          const pulls = pullsOf(open, tickets, reviews, comments, me);
          // a stack's canvas: the canvas of the first of its tickets that has one
          const canvasOf = (ids: ReadonlyArray<string>) => ids.flatMap((id) => canvases.ofTicket(roomId, id) ?? []).map((canvas) => canvasPath(roomId, canvas.id))[0];
          const withCanvases: typeof pulls =
            "none" in pulls
              ? pulls
              : {
                  ...pulls,
                  stacks: pulls.stacks.map((stack) => {
                    const canvas = canvasOf([...stack.chain, ...stack.pulls.flatMap((pull) => pull.reviews)].map((ticket) => ticket.id));
                    return canvas ? { ...stack, canvas } : stack;
                  }),
                };
          return { room: projects.room, projects: projects.projects, pulls: withCanvases, readAt: new Date().toISOString() } satisfies PullRequestsData;
        }),
    };
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
