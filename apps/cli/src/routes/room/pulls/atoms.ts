import { Effect, Stream } from "effect";
import { AsyncResult, Atom } from "effect/reactivity";
import type { LocalState } from "@collagen/p2p";
import { sameName } from "../../../lib/names";
import { inProjectOrder, projectOrderOf } from "../../../lib/projectOrder";
import { PullRequests } from "../../../services/PullRequests";
import { ReviewPages } from "../../../services/ReviewLive";
import { Rooms } from "../../../services/Rooms";
import { runtimeAtom } from "../../../app/runtime";
import { roomAtom } from "../../atoms";
import { stateAtom } from "../atoms";

/** The focused room's open pull requests of one project held here: read
 *  from the host when its tab opens, the room changes, or the reader
 *  refreshes (PullRequests). null while they are being read. */
export const pullsAtom = Atom.family((project: string) =>
  runtimeAtom.atom(
    Stream.unwrap(
      Effect.gen(function* () {
        const rooms = yield* Rooms;
        const pulls = yield* PullRequests;
        return rooms.watch((handle) => pulls.view(handle.id, project));
      }),
    ),
  ),
);

/** The project whose pull requests are shown, by name: null, the person's
 *  first — as it is each time the tab is opened (useTabs). */
export const pullsProjectAtom = Atom.keepAlive(Atom.make<string | null>(null));

/** The projects held here, in the person's order, and the one whose pull
 *  requests are shown: the one chosen while it is still here, else the first. */
export const pullsShownAtom = Atom.make((get) => {
  const roomId = AsyncResult.getOrElse(get(roomAtom), () => ({ id: "", name: "" })).id;
  const state = AsyncResult.getOrElse(get(stateAtom), (): LocalState => ({ preferredAi: null, rooms: {} }));
  const chosen = get(pullsProjectAtom);
  const projects = inProjectOrder(state.rooms[roomId] ?? [], (project) => project.name, projectOrderOf(state, roomId)).map((project) => project.name);
  return { projects, shown: projects.find((project) => chosen !== null && sameName(project, chosen)) ?? projects[0] };
});

/** r: the focused room's pull requests, read from the host again. */
export const refreshPullsAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* () {
    const room = yield* (yield* Rooms).current;
    yield* (yield* PullRequests).refresh(room.id);
  }),
);

/** The row the cursor is on, by what it is — kept while the reader opens a
 *  ticket and comes back, and across a refresh. */
export const pullsCursorAtom = Atom.keepAlive(Atom.make<string | null>(null));

/** The stacks opened to their parts, by their bottom pull request's number. */
export const openStacksAtom = Atom.keepAlive(Atom.make<ReadonlySet<number>>(new Set<number>()));

/** d: drafts collagen has no review of, shown too. */
export const pullDraftsAtom = Atom.keepAlive(Atom.make(false));

/** o: a project's pull requests as a web page, in the person's browser
 *  (ReviewPages.showPulls); with no project, the room's, which goes on to
 *  the person's first. */
export const openPullsPageAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ project }: { project?: string }) {
    const room = yield* (yield* Rooms).current;
    yield* Effect.log(yield* (yield* ReviewPages).showPulls(room.id, project));
  }),
);
