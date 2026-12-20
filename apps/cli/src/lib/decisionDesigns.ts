import { decisionsOf, visibleTo, type DesignAt, type ReviewContext, type Ticket } from "@collagen/p2p";
import { finalOf, partKey, versionOf, type Frame } from "@collagen/review-web/canvasData";
import { usesPart } from "@collagen/review-web/canvasDraw";
import type { DecisionDesign, DesignSpot, FrameDrawn } from "@collagen/review-web/data";
import type { Canvases } from "../services/Canvases";
import { canvasPath } from "./pageAddress";

// Each decision of a review beside the spot on a canvas its task's log
// recorded for it, as the review page draws it and an agent reads it: the
// part, the element, the frame or the row — whichever is the smallest the
// log knew — on whichever ticket's canvas it is. A ticket the reader may not
// see yet says nothing of its canvas (skill who-sees-what).

type CanvasReads = Pick<Canvases["Service"], "get" | "foldedInto" | "ticketOf" | "rows" | "frames" | "parts" | "finalSets">;

/** The ticket a design's canvas is for: none on a canvas of no ticket. */
const ticketOfDesign = (canvases: Pick<CanvasReads, "ticketOf">, design: DesignAt): string | undefined => design.ticket ?? canvases.ticketOf(design.canvas);

/** Whether `me` may see a design: its canvas's ticket passes the room's gate. */
export const designSeen = (design: DesignAt, all: ReadonlyMap<string, Ticket>, me: string): boolean => seenBy(design.ticket, all, me);

const seenBy = (ticketId: string | undefined, all: ReadonlyMap<string, Ticket>, me: string): boolean => {
  if (ticketId === undefined) return true;
  const ticket = all.get(ticketId);
  return ticket !== undefined && visibleTo(ticket, all, me);
};

const drawnOf = ({ id, name, device, theme, html, css }: Frame): FrameDrawn => ({ id, name, device, theme, html, ...(css ? { css } : {}) });

/** A decision's design as the review page draws it: at the smallest depth
 *  recorded, with what has gone from the canvas since said, and whether the
 *  frame is as it was when the decision was logged. `own`: the tickets whose
 *  canvas needs no naming (the review and its task). */
export const designOf = (canvases: CanvasReads, roomId: string, design: DesignAt, deviation: string | undefined, all: ReadonlyMap<string, Ticket>, me: string, own: ReadonlySet<string>): DecisionDesign => {
  const ticketId = ticketOfDesign(canvases, design);
  if (!seenBy(ticketId, all, me)) return { hidden: true };
  const canvasId = canvases.foldedInto(design.canvas) ?? design.canvas;
  const canvas = canvases.get(canvasId);
  const ticket = ticketId === undefined ? undefined : all.get(ticketId);
  const said = {
    handle: design.handle,
    ...(ticket && !own.has(ticket.id) ? { on: { kind: ticket.kind, title: ticket.title ?? ticket.goal } } : {}),
    ...(deviation ? { deviation } : {}),
  };
  // a canvas of another room, or one not here yet, is not drawn
  if (!canvas || canvas.roomId !== roomId) return { ...said, path: canvasPath(roomId, canvasId), moment: "now", drawn: { at: "gone", what: "row" } };
  const rows = canvases.rows(canvasId);
  const frames = canvases.frames(canvasId);
  const parts = canvases.parts(canvasId);
  const spot = (fields: Omit<DesignSpot, "handle" | "on" | "deviation">): DesignSpot => ({ ...said, ...fields });
  // a shared part with no frame named: drawn in a frame that uses it, the final row's first
  if (design.part !== undefined && design.row === undefined) {
    const part = parts.find((each) => partKey(each.name) === partKey(design.part!));
    if (!part) return spot({ path: canvasPath(roomId, canvasId), moment: "now", drawn: { at: "gone", what: "part" } });
    const final = finalOf(canvases.finalSets(canvasId), rows)?.row;
    const using = frames.filter((frame) => usesPart(frame.html, part.name, parts));
    const frame = using.find((each) => each.row === final) ?? using.at(-1);
    const row = frame ? rows.find((each) => each.id === frame.row) : undefined;
    return spot({
      path: canvasPath(roomId, canvasId, row && frame ? { row: row.label, frame: frame.name } : undefined),
      ...(row ? { row: canvasPath(roomId, canvasId, { row: row.label }) } : {}),
      moment: "now",
      drawn: { at: "part", part: part.name, ...(frame ? { frame: drawnOf(frame) } : {}), parts },
    });
  }
  const row = rows.find((each) => each.id === design.rowId) ?? rows.find((each) => each.label === design.row);
  if (!row) return spot({ path: canvasPath(roomId, canvasId), moment: "now", drawn: { at: "gone", what: "row" } });
  const rowFrames = frames.filter((frame) => frame.row === row.id);
  const rowPath = canvasPath(roomId, canvasId, { row: row.label });
  const wanted = design.frameId ?? design.frame;
  const frame = wanted === undefined ? undefined : (rowFrames.find((each) => each.id === design.frameId) ?? rowFrames.find((each) => each.name === design.frame));
  if (!frame) return spot({ path: rowPath, row: rowPath, moment: "now", drawn: { at: "row", frames: rowFrames.map(drawnOf), parts, ...(wanted === undefined ? {} : { fellBack: true as const }) } });
  const moment = design.version === undefined ? "now" : design.version === versionOf(frame, parts) ? "logged" : "changed";
  const at = { path: canvasPath(roomId, canvasId, { row: row.label, frame: frame.name }), row: rowPath, moment } as const;
  return design.spot
    ? spot({ ...at, drawn: { at: "element", element: design.spot, frame: drawnOf(frame), parts } })
    : spot({ ...at, drawn: { at: "frame", frame: drawnOf(frame), parts } });
};

/** Each of a review's decisions and forks that its task's log tied to a
 *  design, by the review's id for it ("d1", "f2"), read through decisionsOf. */
export const decisionDesignsOf = (canvases: CanvasReads, roomId: string, ticket: Ticket, all: ReadonlyMap<string, Ticket>, review: ReviewContext, me: string): ReadonlyMap<string, DecisionDesign> => {
  const { task, decisions } = decisionsOf(ticket, all, [review]);
  const own = new Set([ticket.id, ...(task ? [task] : [])]);
  return new Map(decisions.flatMap((decision) => (decision.reviewId && decision.design ? [[decision.reviewId, designOf(canvases, roomId, decision.design, decision.deviation, all, me, own)] as const] : [])));
};

/** A design as an agent reads it: where it is (the ticket whose canvas it
 *  is on, and its handle there), and what it is, in words — or that it is on a ticket
 *  the reader may not see. `moment`: how the page draws it, when known. */
export const designWords = (design: DesignAt, all: ReadonlyMap<string, Ticket>, me: string, moment?: DesignSpot["moment"]): string => {
  const ticketId = design.ticket;
  if (!seenBy(ticketId, all, me)) return "on a hidden ticket";
  const ticket = ticketId === undefined ? undefined : all.get(ticketId);
  const what =
    design.part !== undefined && design.row === undefined
      ? `the shared part ${design.part}`
      : design.spot
        ? `"${design.spot.label ?? design.spot.name}" on frame ${design.frame} of row ${design.row}`
        : design.frame !== undefined
          ? `frame ${design.frame} of row ${design.row}`
          : `row ${design.row}`;
  const where = ticket ? `${ticket.id.slice(0, 8)} ${design.handle}` : `canvas ${design.canvas.slice(0, 8)} ${design.handle}`;
  const whose = ticket ? `, on ${ticket.kind} "${ticket.title ?? ticket.goal}"` : "";
  const when = moment === "changed" ? "; the frame changed since" : "";
  return `${where} (${what}${whose}${when})`;
};
