import { isTake, type Ticket } from "@collagen/p2p";
import { favoritesOf, finalOf, type Row } from "@collagen/review-web/canvasData";
import type { ChosenRow, ReviewCanvas } from "@collagen/review-web/data";
import type { Canvases } from "../services/Canvases";
import { lineage } from "./mergeTickets";
import { canvasPath } from "./pageAddress";

/** Who posted a verdict on a ticket, by key. */
const takersOf = (ticket: Ticket): ReadonlySet<string> =>
  new Set(
    ticket.steps
      .filter((step) => isTake(step) && (step.status === "settled" || step.status === "failed"))
      .flatMap((step) => (step.owner ? [step.owner] : [])),
  );

/** Every row one builds on, and what those build on, the first made first. */
const builtOn = (row: Row, rows: ReadonlyArray<Row>): ReadonlyArray<Row> => {
  const byLabel = new Map(rows.map((candidate) => [candidate.label, candidate]));
  const found = new Map<string, Row>();
  const next = [...row.basedOn];
  for (let label = next.pop(); label !== undefined; label = next.pop()) {
    const source = byLabel.get(label);
    if (!source || source.id === row.id || found.has(source.id)) continue;
    found.set(source.id, source);
    next.push(...source.basedOn);
  }
  return [...found.values()].sort((left, right) => left.at.localeCompare(right.at));
};

/** The canvases a ticket and the tickets it came from were drawn on, the
 *  earliest first: on each, its final row first, then every other person's
 *  favorite, with what it was built on and what was said on it. The final
 *  row, and a favorite of someone who posted a verdict on the canvas's ticket
 *  or on `ticket`, come with their frames. Only tickets `me` may see; a
 *  ticket with no canvas adds none. */
export const reviewCanvasesOf = (
  canvases: Pick<Canvases["Service"], "ofTicket" | "rows" | "frames" | "parts" | "favorites" | "finalSets" | "stickers">,
  roomId: string,
  ticket: Ticket,
  all: ReadonlyMap<string, Ticket>,
  me: string,
): ReadonlyArray<ReviewCanvas> =>
  lineage([ticket.id], all, me).flatMap((source) => {
    const canvas = canvases.ofTicket(roomId, source.id);
    if (!canvas) return [];
    const rows = canvases.rows(canvas.id);
    const frames = canvases.frames(canvas.id);
    const frameNames = new Map(frames.map((frame) => [frame.id, frame.name]));
    const stickers = canvases.stickers(canvas.id);
    const takers = new Set([...takersOf(source), ...takersOf(ticket)]);
    const final = finalOf(canvases.finalSets(canvas.id), rows);
    const favorites = [...favoritesOf(canvases.favorites(canvas.id), rows).values()].sort((left, right) => left.at.localeCompare(right.at) || left.row.localeCompare(right.row));
    const chosenIds = [...new Set([...(final ? [final.row] : []), ...favorites.map((favorite) => favorite.row)])];
    const chosen = chosenIds.flatMap((id): ReadonlyArray<ChosenRow> => {
      const row = rows.find((candidate) => candidate.id === id);
      if (!row) return [];
      const on = stickers.filter((sticker) => sticker.row === row.id).sort((left, right) => left.at.localeCompare(right.at));
      const favoriteOf = favorites
        .filter((favorite) => favorite.row === row.id)
        .map((favorite) => ({ by: favorite.by.name, ...(favorite.by.key !== undefined && takers.has(favorite.by.key) ? { reviewed: true as const } : {}) }));
      const isFinal = final?.row === row.id;
      return [
        {
          path: canvasPath(roomId, canvas.id, { row: row.label }),
          label: row.label,
          title: row.title,
          ...(row.note ? { note: row.note } : {}),
          ...(isFinal ? { final: { by: final.by.name } } : {}),
          favoriteOf,
          upvotes: on.filter((sticker) => sticker.kind === "upvote").length,
          downvotes: on.filter((sticker) => sticker.kind === "downvote").length,
          said: on.flatMap((sticker) => {
            const frame = sticker.frame ? frameNames.get(sticker.frame) : undefined;
            return sticker.note ? [{ kind: sticker.kind, note: sticker.note, by: sticker.by.name, ...(frame ? { frame } : {}) }] : [];
          }),
          from: builtOn(row, rows).map((built) => ({ label: built.label, title: built.title, path: canvasPath(roomId, canvas.id, { row: built.label }) })),
          ...(isFinal || favoriteOf.some((favorite) => favorite.reviewed)
            ? {
                drawn: {
                  frames: frames.filter((frame) => frame.row === row.id).map(({ id, name, device, theme, html, css }) => ({ id, name, device, theme, html, ...(css ? { css } : {}) })),
                  parts: canvases.parts(canvas.id),
                },
              }
            : {}),
        },
      ];
    });
    return [
      {
        ticket: { id: source.id, kind: source.kind, title: source.title ?? source.goal },
        canvas: { id: canvas.id, name: canvas.name, path: canvasPath(roomId, canvas.id) },
        rows: rows.length,
        chosen,
      },
    ];
  });
