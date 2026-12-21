import { Effect, Schedule, Stream, SubscriptionRef } from "effect";
import { diagnostics, type DiagnosticContext } from "../../../diagnostics";
import { Attachments } from "../../../services/Attachments";
import { Outbox } from "../../../services/Outbox";
import { Rooms } from "../../../services/Rooms";
import { IdentityService } from "../../../services/Identity";
import { Transcripts } from "../../../services/Transcripts";
import { runtimeAtom } from "../../../app/runtime";
import { Harnesses } from "../../../services/Harness";
import { Jobs } from "../../../services/Jobs";
import { SelfReview } from "../../../services/SelfReview";
import { StateStore } from "../../../services/StateStore";
import { Canvases } from "../../../services/Canvases";
import { ReviewPages } from "../../../services/ReviewLive";

/** Run one diagnostic from the registry with the params the page derived. */
export const runDiagnosticAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ id, params, context }: { id: string; params: unknown; context: DiagnosticContext }) {
    const diagnostic = diagnostics.find((candidate) => candidate.id === id);
    if (!diagnostic) return `no diagnostic named ${id}`;
    const rooms = yield* Rooms;
    const transcripts = yield* Transcripts;
    const attachments = yield* Attachments;
    const { identity } = yield* IdentityService;
    const harnesses = yield* Harnesses;
    const store = yield* StateStore;
    const jobs = yield* Jobs;
    const canvases = yield* Canvases;
    const selfReview = yield* SelfReview;
    return yield* diagnostic.run(params, context, { rooms, transcripts, attachments, harnesses, jobs, selfReview, canvases, state: store.get, me: identity.pubkey });
  }),
);

/** Take a step nobody has: the person's own act, through the outbox like any
 *  write — the same one take-step makes for their agent. */
export const takeStepAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ roomId, ticketId, stepId, title }: { roomId: string; ticketId: string; stepId: string; title: string }) {
    return yield* (yield* Outbox).tell({ roomId, to: "the room", title: `${title} · ${stepId} taken`, outgoing: { kind: "take", ticketId, stepId } });
  }),
);

/** Each ticket's canvas, by the ticket's id: its name and how many
 *  rows it holds. A canvas is made from a chat, so it is read again. */
export const canvasesAtom = runtimeAtom.atom(
  Stream.unwrap(
    Effect.gen(function* () {
      const canvases = yield* Canvases;
      const rooms = yield* Rooms;
      const read = Effect.gen(function* () {
        const each: Record<string, { roomId: string; name: string; rows: number }> = {};
        for (const handle of yield* SubscriptionRef.get(rooms.handles)) {
          for (const canvas of canvases.list(handle.id)) {
            if (canvases.ticketOf(canvas.id) === canvas.id) each[canvas.id] = { roomId: handle.id, name: canvas.name, rows: canvases.rows(canvas.id).length };
          }
        }
        return each;
      });
      return Stream.fromEffectSchedule(read, Schedule.spaced("2 seconds")).pipe(Stream.changesWith((first, second) => JSON.stringify(first) === JSON.stringify(second)));
    }),
  ),
);

/** A ticket's canvas, in the person's browser. */
export const openCanvasAtom = runtimeAtom.fn(
  Effect.fnUntraced(function* ({ roomId, canvasId }: { roomId: string; canvasId: string }) {
    yield* Effect.log(yield* (yield* ReviewPages).showCanvas(roomId, canvasId));
  }),
);
