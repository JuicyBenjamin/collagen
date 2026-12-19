import { isTake, type Ticket } from "@collagen/p2p";
import type { Proposal } from "@collagen/review-web/canvasData";
import type { Design } from "@collagen/review-web/data";
import type { Canvases } from "../services/Canvases";
import { lineage } from "./mergeTickets";
import { canvasPath } from "./pageAddress";

/** Who posted a take on a ticket, by key. */
const takersOf = (ticket: Ticket): ReadonlySet<string> =>
  new Set(
    ticket.steps
      .filter((step) => isTake(step) && (step.status === "settled" || step.status === "failed"))
      .flatMap((step) => (step.owner ? [step.owner] : [])),
  );

/** Every proposal one builds on, and what those build on, the first made first. */
const builtOn = (
  proposal: Proposal,
  proposals: ReadonlyArray<Proposal>,
): ReadonlyArray<Proposal> => {
  const byLabel = new Map(proposals.map((candidate) => [candidate.label, candidate]));
  const found = new Map<string, Proposal>();
  const next = [...proposal.basedOn];
  for (let label = next.pop(); label !== undefined; label = next.pop()) {
    const source = byLabel.get(label);
    if (!source || source.id === proposal.id || found.has(source.id)) continue;
    found.set(source.id, source);
    next.push(...source.basedOn);
  }
  return [...found.values()].sort((left, right) => left.at.localeCompare(right.at));
};

/** The canvases a ticket and the tickets it came from were designed on, the
 *  earliest first: on each, what every person picked, what it was built on
 *  and what was said on it. A pick by someone who posted a take on the
 *  canvas's ticket or on `ticket` is the design they propose, and comes with
 *  its screens. Only tickets `me` may see; a ticket with no canvas adds none. */
export const designsOf = (
  canvases: Pick<
    Canvases["Service"],
    "ofTicket" | "proposals" | "screens" | "parts" | "picks" | "stickers"
  >,
  roomId: string,
  ticket: Ticket,
  all: ReadonlyMap<string, Ticket>,
  me: string,
): ReadonlyArray<Design> =>
  lineage([ticket.id], all, me).flatMap((source) => {
    const canvas = canvases.ofTicket(roomId, source.id);
    if (!canvas) return [];
    const proposals = canvases.proposals(canvas.id);
    const screens = canvases.screens(canvas.id);
    const screenNames = new Map(screens.map((screen) => [screen.id, screen.name]));
    const stickers = canvases.stickers(canvas.id);
    const takers = new Set([...takersOf(source), ...takersOf(ticket)]);
    const picks = [...canvases.picks(canvas.id)]
      .sort((left, right) => left.at.localeCompare(right.at))
      .flatMap((pick) => {
        const proposal = proposals.find((candidate) => candidate.id === pick.proposal);
        if (!proposal) return [];
        const on = stickers
          .filter((sticker) => sticker.proposal === proposal.id)
          .sort((left, right) => left.at.localeCompare(right.at));
        const proposes = pick.by.key !== undefined && takers.has(pick.by.key);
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
              const screen = sticker.screen ? screenNames.get(sticker.screen) : undefined;
              return sticker.note
                ? [
                    {
                      kind: sticker.kind,
                      note: sticker.note,
                      by: sticker.by.name,
                      ...(screen ? { screen } : {}),
                    },
                  ]
                : [];
            }),
            from: builtOn(proposal, proposals).map((built) => ({
              label: built.label,
              title: built.title,
              path: canvasPath(roomId, canvas.id, built.id),
            })),
            ...(proposes
              ? {
                  proposed: {
                    screens: screens
                      .filter((screen) => screen.proposal === proposal.id)
                      .map(({ id, name, device, theme, html, css }) => ({
                        id,
                        name,
                        device,
                        theme,
                        html,
                        ...(css ? { css } : {}),
                      })),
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
        proposals: proposals.length,
        picks,
      },
    ];
  });
