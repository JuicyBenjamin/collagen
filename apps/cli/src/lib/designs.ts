import type { Ticket } from "@collagen/p2p";
import type { Design } from "@collagen/review-web/data";
import type { Canvases } from "../services/Canvases";
import { lineage } from "./mergeTickets";
import { canvasPath } from "./pageAddress";

/** The canvases a ticket and the tickets it came from were designed on, the
 *  earliest first: on each, what every person picked and what was said on
 *  their pick. Only tickets `me` may see; a ticket with no canvas adds none. */
export const designsOf = (
  canvases: Pick<Canvases["Service"], "ofTicket" | "proposals" | "screens" | "picks" | "stickers">,
  roomId: string,
  ticket: Ticket,
  all: ReadonlyMap<string, Ticket>,
  me: string,
): ReadonlyArray<Design> =>
  lineage([ticket.id], all, me).flatMap((source) => {
    const canvas = canvases.ofTicket(roomId, source.id);
    if (!canvas) return [];
    const proposals = canvases.proposals(canvas.id);
    const screens = new Map(canvases.screens(canvas.id).map((screen) => [screen.id, screen.name]));
    const stickers = canvases.stickers(canvas.id);
    const picks = [...canvases.picks(canvas.id)]
      .sort((left, right) => left.at.localeCompare(right.at))
      .flatMap((pick) => {
        const proposal = proposals.find((candidate) => candidate.id === pick.proposal);
        if (!proposal) return [];
        const on = stickers.filter((sticker) => sticker.proposal === proposal.id).sort((left, right) => left.at.localeCompare(right.at));
        return [
          {
            by: pick.by.name,
            path: canvasPath(roomId, canvas.id, proposal.id),
            label: proposal.label,
            title: proposal.title,
            ...(proposal.note ? { note: proposal.note } : {}),
            likes: on.filter((sticker) => sticker.kind === "like").length,
            dislikes: on.filter((sticker) => sticker.kind === "dislike").length,
            said: on.flatMap((sticker) => {
              const screen = sticker.screen ? screens.get(sticker.screen) : undefined;
              return sticker.note ? [{ kind: sticker.kind, note: sticker.note, by: sticker.by.name, ...(screen ? { screen } : {}) }] : [];
            }),
          },
        ];
      });
    return [
      {
        ticket: { id: source.id, kind: source.kind, title: source.title ?? source.goal },
        canvas: { id: canvas.id, name: canvas.name, path: canvasPath(roomId, canvas.id) },
        proposals: proposals.length,
        picks,
      },
    ];
  });
