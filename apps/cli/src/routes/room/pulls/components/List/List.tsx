import { useState } from "react";
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import type { OpenPull, PullStack, PullTicket } from "@collagen/review-web/data";
import { pullsShown, stackState } from "@collagen/review-web/pullsShown";
import { Focusable } from "../../../../../components/Focusable";
import { FollowScroll } from "../../../../../components/FollowScroll";
import { isEnter } from "../../../../../components/keys";
import { theme } from "../../../../../app/theme";
import { to, useRouter } from "../../../../../app/router";
import { clamp } from "../../../../../lib/math";
import { cells, fitColumns } from "../../../../../lib/columns";
import { age } from "../../../../../lib/ticketSummary";
import { pullsOf, type ProjectOpen } from "../../../../../services/PullRequests";
import { ticketsAtom } from "../../../overview/components/Tickets/atoms";
import { commentsAtom, identityAtom, reviewsAtom } from "../../../atoms";
import { openLinkAtom } from "../../../merges/atoms";
import { openStacksAtom, pullDraftsAtom, pullsAtom, pullsCursorAtom, refreshPullsAtom } from "../../atoms";
import { CURSOR, GAP, Row } from "./components/Row";
import { Ticket } from "./components/Ticket";

/** One line of the list: a stack (one pull request, or several built on
 *  each other), a ticket it came from on its tree, a part of an opened
 *  stack, or a part's review ticket under it. */
type Line =
  | { readonly kind: "stack"; readonly key: string; readonly stack: PullStack }
  | { readonly kind: "part"; readonly key: string; readonly pull: OpenPull }
  | { readonly kind: "ticket"; readonly key: string; readonly ticket: PullTicket; readonly last: boolean; readonly indent: number; readonly url: string };

/** One project's open pull requests, newest first: a stack is one line,
 *  its parts folded, the collagen tickets it came from on a tree under it.
 *  → opens a stack to its parts, each with its review ticket; enter opens
 *  a ticket's page, p the pull request, r reads them again, d shows the
 *  drafts collagen has no review of. */
export function List({ project }: { project: string }) {
  const read = AsyncResult.getOrElse(useAtomValue(pullsAtom(project)), () => null as ProjectOpen | null);
  const refresh = useAtomSet(refreshPullsAtom);
  const tickets = AsyncResult.getOrElse(useAtomValue(ticketsAtom), () => [] as const);
  const reviews = AsyncResult.getOrElse(useAtomValue(reviewsAtom), () => [] as const);
  const comments = AsyncResult.getOrElse(useAtomValue(commentsAtom), () => [] as const);
  const identity = AsyncResult.getOrElse(useAtomValue(identityAtom), () => null);
  const openLink = useAtomSet(openLinkAtom);
  const opened = useAtomValue(openStacksAtom);
  const setOpened = useAtomSet(openStacksAtom);
  const drafts = useAtomValue(pullDraftsAtom);
  const setDrafts = useAtomSet(pullDraftsAtom);
  const { navigate } = useRouter();
  const selKey = useAtomValue(pullsCursorAtom);
  const setSelKey = useAtomSet(pullsCursorAtom);
  const [pane, setPane] = useState<number | undefined>(undefined);

  const me = identity?.pubkey ?? "";
  const now = Date.now();
  const pulls = read ? pullsOf(read, new Map(tickets.map((ticket) => [ticket.id, ticket] as const)), reviews, comments, me) : null;
  const shown = pulls && "stacks" in pulls ? pullsShown(pulls.stacks, "all", drafts) : { stacks: [], hidden: 0 };

  const lines: Array<Line> = [];
  for (const stack of shown.stacks) {
    const bottom = stack.pulls[0]!;
    lines.push({ kind: "stack", key: `s-${bottom.number}`, stack });
    stack.chain.forEach((ticket, index) => lines.push({ kind: "ticket", key: `t-${bottom.number}-${ticket.id}`, ticket, last: index === stack.chain.length - 1 && !opened.has(bottom.number), indent: 0, url: bottom.url }));
    if (stack.pulls.length > 1 && opened.has(bottom.number))
      for (const pull of stack.pulls) {
        lines.push({ kind: "part", key: `p-${pull.number}`, pull });
        pull.reviews.forEach((ticket, index) => lines.push({ kind: "ticket", key: `r-${pull.number}-${ticket.id}`, ticket, last: index === pull.reviews.length - 1, indent: 2, url: pull.url }));
      }
  }
  const last = Math.max(0, lines.length - 1);
  const found = selKey === null ? -1 : lines.findIndex((line) => line.key === selKey);
  const sel = found < 0 ? 0 : found;
  const current = lines[sel];
  const at = (index: number) => {
    const line = lines[clamp(index, 0, last)];
    if (line) setSelKey(line.key);
    return true;
  };
  // the stack a line is in, to open or fold from any of its lines
  const stackAt = (index: number): PullStack | undefined => lines.slice(0, index + 1).findLast((line) => line.kind === "stack")?.stack;
  const fold = (open: boolean) => {
    const stack = stackAt(sel);
    if (!stack || stack.pulls.length < 2) return false;
    const bottom = stack.pulls[0]!.number;
    const next = new Set(opened);
    if (open) next.add(bottom);
    else next.delete(bottom);
    setOpened(next);
    setSelKey(`s-${bottom}`);
    return true;
  };

  const who = (pull: OpenPull) => (pull.mine ? "self" : pull.author);
  const infoOf = (line: Line): string => {
    if (line.kind === "stack") {
      const bottom = line.stack.pulls[0]!;
      const approved = line.stack.pulls.filter((pull) => pull.state === "approved").length;
      return `${line.stack.pulls.length > 1 ? ` · ${approved} of ${line.stack.pulls.length} approved` : ` · #${bottom.number}`} · ${who(bottom)} · ${age(Date.parse(bottom.updated), now)}`;
    }
    return line.kind === "part" ? ` · #${line.pull.number}` : "";
  };
  const stateOfLine = (line: Line) => (line.kind === "stack" ? stackState(line.stack) : line.kind === "part" ? line.pull.state : "waiting");
  const rows = lines.filter((line) => line.kind !== "ticket");
  const { lead, info } = fitColumns(
    {
      lead: Math.max(0, ...rows.map((line) => cells(line.kind === "stack" ? line.stack.pulls[0]!.title : line.kind === "part" ? `  ${line.pull.title}` : "") + 3)),
      info: Math.max(0, ...rows.map((line) => cells(stateOfLine(line) + infoOf(line)))),
    },
    pane === undefined ? undefined : pane - CURSOR - GAP,
  );
  const reading = read === null;
  const ticketHere = current?.kind === "ticket";
  const urlHere = current?.kind === "stack" ? current.stack.pulls[0]!.url : current?.kind === "part" ? current.pull.url : current?.kind === "ticket" ? current.url : undefined;

  return (
    <Focusable
      id="pulls"
      hint={`↑↓ select${current && stackAt(sel)?.pulls.length! > 1 ? " · →← open" : ""}${ticketHere ? " · enter open" : ""}${urlHere ? " · p pull request" : ""} · d drafts · r refresh`}
      flexDirection="column"
      flexGrow={1}
      flexShrink={1}
      marginTop={1}
      onKey={(key) => {
        if (key.name === "r") return refresh(), true;
        if (key.name === "d") return setDrafts(!drafts), true;
        if (lines.length === 0) return false;
        if (key.name === "up" && sel > 0) return at(sel - 1);
        if (key.name === "down" && sel < last) return at(sel + 1);
        if (key.name === "home") return at(0);
        if (key.name === "end") return at(last);
        if (key.name === "right") return fold(true);
        if (key.name === "left") return fold(false);
        if (isEnter(key) && current?.kind === "ticket") return navigate(to.ticket(current.ticket.id, "room/pulls")), true;
        if (key.name === "p" && urlHere) return openLink({ url: urlHere }), true;
        return false;
      }}
    >
      {(focused) => (
        <>
          <text truncate wrapMode="none" flexShrink={0}>
            <span fg={focused ? theme.accent : theme.fg}>pull requests</span>
            {pulls && "none" in pulls ? <span fg={theme.dim}> · {pulls.none}</span> : null}
            {reading ? <span fg={theme.dim}> · reading…</span> : null}
            {shown.hidden > 0 ? <span fg={theme.dim}> · {shown.hidden} {shown.hidden === 1 ? "draft" : "drafts"} hidden</span> : null}
          </text>
          {!reading && pulls && "stacks" in pulls && lines.length === 0 ? (
            <text fg={theme.dim} truncate wrapMode="none">
              {"  "}none open
            </text>
          ) : (
            <FollowScroll follow={current ? (sel === 0 ? "start" : { id: current.key }) : null} onWidth={setPane} flexGrow={1}>
              {lines.map((line) =>
                line.kind === "ticket" ? (
                  <Ticket key={line.key} id={line.key} ticket={line.ticket} last={line.last} indent={line.indent} selected={focused && line.key === current?.key} />
                ) : (
                  <Row
                    key={line.key}
                    id={line.key}
                    title={line.kind === "stack" ? line.stack.pulls[0]!.title : line.pull.title}
                    size={line.kind === "stack" ? line.stack.pulls.length : 1}
                    state={stateOfLine(line)}
                    info={infoOf(line)}
                    selected={focused && line.key === current?.key}
                    lead={lead}
                    infoWidth={info}
                    indent={line.kind === "part" ? 2 : 0}
                  />
                ),
              )}
            </FollowScroll>
          )}
        </>
      )}
    </Focusable>
  );
}
