import type { PullState } from "@collagen/review-web/data";
import { theme } from "../../../../../../app/theme";
import { clip } from "../../../../../../lib/columns";

/** The cursor's columns, before every row. */
export const CURSOR = 4;
/** Between the title and what it waits on. */
export const GAP = 2;

/** What a pull request waits on, in the colour its word already says. */
export const STATE_COLOR: Readonly<Record<PullState, string>> = {
  approved: theme.ok,
  "changes requested": theme.warn,
  "checks failing": theme.warn,
  review: theme.accent,
  draft: theme.dim,
  waiting: theme.dim,
};

/** A stack, or one of its parts when it is opened: `indent` deeper, its
 *  title, then a word for what it waits on and the rest, dim. */
export function Row({ id, title, size, state, info, selected, lead, infoWidth, indent }: { id: string; title: string; size: number; state: PullState; info: string; selected: boolean; lead: number; infoWidth: number; indent: number }) {
  const color = selected ? theme.accent : theme.fg;
  return (
    <box id={id} flexDirection="row" flexShrink={0}>
      <text fg={color} wrapMode="none" flexShrink={0}>
        {selected ? "  › " : "    "}
        {" ".repeat(indent)}
      </text>
      <text fg={color} truncate wrapMode="none" flexBasis={lead} flexShrink={1} minWidth={0}>
        {title}
        {size > 1 ? <span fg={theme.dim}> ◇{size}</span> : null}
      </text>
      {infoWidth > 0 ? (
        <text wrapMode="none" flexBasis={infoWidth} flexShrink={0} marginLeft={GAP}>
          <span fg={STATE_COLOR[state]}>{state}</span>
          <span fg={theme.dim}>{clip(info, Math.max(0, infoWidth - state.length))}</span>
        </text>
      ) : null}
    </box>
  );
}
