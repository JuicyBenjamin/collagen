import { Effect, Schedule, Stream, SubscriptionRef } from "effect";
import { type LocalState } from "@collagen/p2p";
import { AiStatus } from "../../services/AiStatus";
import { Attachments } from "../../services/Attachments";
import { IdentityService } from "../../services/Identity";
import { Outbox } from "../../services/Outbox";
import { Rooms } from "../../services/Rooms";
import { StateStore } from "../../services/StateStore";
import { Updates } from "../../services/Updates";
import { runtimeAtom } from "../../app/runtime";
import { doorLine, troubleOf, type Trouble, type Waiter } from "../../lib/roomHealth";
import { aiChoices } from "../../services/Adapters";
import { Jobs } from "../../services/Jobs";

// Read by the room layout and/or more than one of its sections. Everything
// room-scoped follows the FOCUSED room — switch rooms and these re-subscribe.

export const identityAtom = runtimeAtom.atom(
  Effect.gen(function* () {
    return (yield* IdentityService).identity;
  }),
);

/** Local per-user state: preferred ai, per-room projects, adopted threads. */
export const stateAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return SubscriptionRef.changes((yield* StateStore).state);
  })),
);

/** All state mutations funnel through here: pass a reducer, StateStore
 *  persists and the daemons re-broadcast the profile.
 *  The reducer is WRAPPED in an object: atom-react treats a bare function
 *  argument to a setter as an updater of the atom's own value (which is an
 *  AsyncResult, not our state) — that ambiguity silently ate every update. */
export const updateStateAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ update }: { update: (s: LocalState) => LocalState }) {
    const store = yield* StateStore;
    yield* store.update(update);
  }),
);

/** The jobs collagen runs the person's AI for, as they change. */
export const jobsAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return SubscriptionRef.changes((yield* Jobs).views);
  })),
);

/** What a person can pick as their AI, in the order the `a` key goes round. */
export const aiChoicesAtom = runtimeAtom.atom(aiChoices);

/** Whether the preferred agent CLI is installed and authenticated. */
export const aiStatusAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return SubscriptionRef.changes((yield* AiStatus).current);
  })),
);

/** Peers present in the focused room (emits the current value on subscribe). */
export const rosterAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.roster));
  })),
);

/** Everyone the focused room's log remembers — names for offline peers. */
export const membersAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.members));
  })),
);

/** Every message in the focused room, in log order — the a2a trace. */
export const traceAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.trace));
  })),
);

/** How the room being looked at stands, for a person: what is in the way,
 *  and who wants in. */
export interface Standing {
  /** what keeps the room from working, in a few words: beside its name */
  readonly brief: string | null;
  /** the same in full, with what to try: on the log page */
  readonly trouble: Trouble | null;
  readonly waiters: ReadonlyArray<Waiter>;
  /** our role here may let them in */
  readonly mayLetIn: boolean;
}

/** The focused room's standing, read every two seconds (the same reading
 *  room-connection gives an AI) and told only when it changed. */
export const standingAtom = runtimeAtom.atom(
  Stream.unwrap(
    Effect.gen(function* () {
      const rooms = yield* Rooms;
      const read = Effect.gen(function* () {
        const state = yield* rooms.connectionOf((yield* rooms.current).id);
        if (!state) return null;
        const trouble = troubleOf(state);
        const standing: Standing = { brief: doorLine(state) ?? trouble?.brief ?? null, trouble, waiters: state.waiters, mayLetIn: state.mayLetIn };
        return standing;
      });
      return Stream.fromEffectSchedule(read, Schedule.spaced("2 seconds")).pipe(Stream.changesWith((first: Standing | null, second: Standing | null) => JSON.stringify(first) === JSON.stringify(second)));
    }),
  ),
);

/** What has gone out of this machine, across rooms, newest first. */
export const outboxAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Outbox).changes;
  })),
);

/** The decisions behind the focused room's review tickets, as the log has it. */
export const reviewsAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.reviews));
  })),
);

/** Comments on the focused room's reviews' code, each with the commit it was written at. */
export const commentsAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.comments));
  })),
);

/** The focused room's steering notes, and every turn on them. */
export const notesAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.notes));
  })),
);
export const noteTurnsAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.noteTurns));
  })),
);

/** Records a newer collagen wrote into the focused room that this build
 *  cannot read yet — a ticket among them is a row saying to update. */
export const unseenAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.unseen));
  })),
);

/** Files attached to the focused room's tickets — references on the log. */
export const attachmentsAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return (yield* Rooms).watch((handle) => SubscriptionRef.changes(handle.room.attachments));
  })),
);
/** Attachments whose file is on this machine — fetched, or attached by us:
 *  id → path. Live: a file landing re-reads the folders. */
export const heldAttachmentsAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    const attachments = yield* Attachments;
    const store = yield* StateStore;
    return Stream.merge(
      SubscriptionRef.changes(attachments.saved).pipe(Stream.map(() => undefined)),
      SubscriptionRef.changes(store.state).pipe(Stream.map(() => undefined)),
    ).pipe(Stream.mapEffect(() => attachments.held));
  })),
);
/** Ask the holder for an attachment's file (both online). */
export const fetchAttachmentAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ roomId, attachmentId }: { roomId: string; attachmentId: string }) {
    return yield* (yield* Attachments).fetch(roomId, attachmentId);
  }),
);
/** Attach files you hold to a ticket — a proposal in your outbox. */
export const attachFilesAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ roomId, ticketId, goal, paths }: { roomId: string; ticketId: string; goal: string; paths: ReadonlyArray<string> }) {
    return yield* (yield* Attachments).attach(roomId, ticketId, goal, paths);
  }),
);

/** Is a newer collagen on npm; is an install running; what to tell the user. */
export const appUpdateAtom = runtimeAtom.atom(
  Stream.unwrap(Effect.gen(function* () {
    return SubscriptionRef.changes((yield* Updates).state);
  })),
);

/** Install the newer version. Resolves true when the app should restart. */
export const installAppUpdateAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* (_: object) {
    return yield* (yield* Updates).install;
  }),
);
