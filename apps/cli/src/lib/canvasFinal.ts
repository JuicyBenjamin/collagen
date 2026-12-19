import { randomUUID } from "node:crypto";
import { isOwned, readySteps, type Ticket } from "@collagen/p2p";
import { finalHead, finalOf, type CanvasAuthor, type FinalSet, type Row } from "@collagen/review-web/canvasData";
import { Effect, Stream, SubscriptionRef } from "effect";
import { canvasSelf, Canvases } from "../services/Canvases";
import { Rooms } from "../services/Rooms";

/** Who may set, move or clear a canvas's final row, by key: whoever its
 *  ticket is assigned to — the owners of its steps that are up now, the
 *  same rule as whose move it is (readySteps); with none up, its author. A
 *  canvas with no ticket: whoever made it. Taking a ticket over passes it on. */
export const finalSetters = (ticket: Ticket | undefined, creator: string | undefined): ReadonlyArray<string> => {
  if (!ticket) return creator ? [creator] : [];
  const owners = [...new Set(readySteps(ticket).filter(isOwned).map((step) => step.owner))];
  return owners.length > 0 ? owners : [ticket.createdBy];
};

/** The setting that makes `label` the final row, or with null clears it;
 *  a string says why not. */
export const draftFinal = (label: string | null, rows: ReadonlyArray<Row>, sets: ReadonlyArray<FinalSet>, by: CanvasAuthor, setters: ReadonlyArray<string>, now: Date): FinalSet | string => {
  if (by.key === undefined || !setters.includes(by.key)) return "only whoever the ticket is assigned to sets the final row";
  const current = finalOf(sets, rows);
  const replaces = finalHead(sets);
  const base = { id: randomUUID(), by, at: now.toISOString(), ...(replaces ? { replaces } : {}) };
  if (label === null) return current ? { ...base, row: null } : "no final row to clear";
  const row = rows.find((each) => each.label.toLowerCase() === label.trim().toLowerCase());
  if (!row) return `no row "${label}" — there are ${rows.map((each) => each.label).join(", ") || "none"}`;
  if (current?.row === row.id) return `${row.label} is final already`;
  return { ...base, row: row.id };
};

/** The tickets of the room a canvas is in, and the canvas's own. */
const ticketOfCanvas = (canvasId: string) =>
  Effect.gen(function* () {
    const canvases = yield* Canvases;
    const canvas = canvases.get(canvasId);
    const handle = canvas ? (yield* SubscriptionRef.get((yield* Rooms).handles)).find((each) => each.id === canvas.roomId) : undefined;
    const linked = canvases.ticketOf(canvasId);
    return handle && linked ? (yield* SubscriptionRef.get(handle.room.tickets)).get(linked) : undefined;
  });

/** Sets, moves or clears (null) a canvas's final row for the person, or
 *  says why not: what the page's Final and the set-final tool both do. */
export const setFinal = (canvasId: string, label: string | null, agent?: string) =>
  Effect.gen(function* () {
    const canvases = yield* Canvases;
    const canvas = canvases.get(canvasId);
    if (!canvas) return "failed: no such canvas";
    const self = yield* canvasSelf;
    const by: CanvasAuthor = { ...self, ...(agent ? { agent } : {}) };
    const rows = canvases.rows(canvasId);
    const setters = finalSetters(yield* ticketOfCanvas(canvasId), canvases.creatorOf(canvasId));
    const drafted = draftFinal(label, rows, canvases.finalSets(canvasId), by, setters, new Date());
    if (typeof drafted === "string") return `failed: ${drafted} on "${canvas.name}"`;
    canvases.putFinal(canvasId, drafted);
    const row = rows.find((each) => each.id === drafted.row);
    return row ? `${row.label} is final on "${canvas.name}"` : `cleared the final row on "${canvas.name}"`;
  });

/** Who may set a canvas's final row, as it changes with its ticket. */
export const finalSettersOf = (canvasId: string) =>
  Stream.unwrap(
    Effect.gen(function* () {
      const canvases = yield* Canvases;
      const canvas = canvases.get(canvasId);
      const handle = canvas ? (yield* SubscriptionRef.get((yield* Rooms).handles)).find((each) => each.id === canvas.roomId) : undefined;
      if (!handle) return Stream.succeed<ReadonlyArray<string>>([]);
      return SubscriptionRef.changes(handle.room.tickets).pipe(
        Stream.map((all) => {
          const linked = canvases.ticketOf(canvasId);
          return finalSetters(linked ? all.get(linked) : undefined, canvases.creatorOf(canvasId));
        }),
        Stream.changesWith((before, after) => before.join() === after.join()),
      );
    }),
  );
