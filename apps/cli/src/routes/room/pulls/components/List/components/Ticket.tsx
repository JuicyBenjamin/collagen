import type { PullTicket } from "@collagen/review-web/data";
import { theme } from "../../../../../../app/theme";
import { KIND_GLYPH } from "../../../../../../lib/glyphs";

/** A collagen ticket on a stack's tree: what it came from, or a part's
 *  review — its kind and name, dim once closed. */
export function Ticket({ id, ticket, last, indent, selected }: { id: string; ticket: PullTicket; last: boolean; indent: number; selected: boolean }) {
  const color = selected ? theme.accent : ticket.closed ? theme.dim : theme.fg;
  return (
    <box id={id} flexDirection="row" flexShrink={0}>
      <text fg={color} wrapMode="none" flexShrink={0}>
        {selected ? "  › " : "    "}
        {" ".repeat(indent)}
        <span fg={theme.dim}>{last ? "└ " : "├ "}</span>
        <span fg={theme.dim}>{ticket.kind === "epic" ? "  " : `${KIND_GLYPH[ticket.kind]} `}</span>
      </text>
      <text fg={color} truncate wrapMode="none" flexShrink={1} minWidth={0}>
        {ticket.name}
      </text>
    </box>
  );
}
