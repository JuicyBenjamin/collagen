import type { PullState } from "@collagen/review-web/data";
import type { HostOpenPull } from "../services/RepoHost";
import type { ReviewedCode } from "./mergeTickets";

// A project's open pull requests as the pull requests list shows them. Pure:
// the pull requests are the host's, the reviews the room's.
//
// A stack is pull requests built on each other: one whose base is another's
// branch sits on it. Every pull request that reaches the same one at the
// bottom is one stack, shown as one row — a change in smaller parts. Its
// parts are listed bottom first, the order they merge in; where two build on
// the same one, the older (lower number) comes first.

/** The pull requests that build on each other, bottom first: one, alone. */
export type OpenStack = ReadonlyArray<HostOpenPull>;

/** Every open pull request in a stack, newest stack first: the one whose
 *  latest part moved last. */
export const stacksOf = (pulls: ReadonlyArray<HostOpenPull>): ReadonlyArray<OpenStack> => {
  const byBranch = new Map(pulls.filter((pull) => !pull.fork).map((pull) => [pull.branch, pull] as const));
  const above = new Map<number, Array<HostOpenPull>>();
  const bottoms: Array<HostOpenPull> = [];
  for (const pull of pulls) {
    const under = byBranch.get(pull.base);
    if (under && under.number !== pull.number) above.set(under.number, [...(above.get(under.number) ?? []), pull]);
    else bottoms.push(pull);
  }
  const seen = new Set<number>();
  const climb = (pull: HostOpenPull): ReadonlyArray<HostOpenPull> => {
    if (seen.has(pull.number)) return [];
    seen.add(pull.number);
    return [pull, ...[...(above.get(pull.number) ?? [])].sort((a, b) => a.number - b.number).flatMap(climb)];
  };
  const stacks = bottoms.map(climb).filter((stack) => stack.length > 0);
  // a ring of branches on each other has no bottom: each of its own
  for (const pull of pulls) if (!seen.has(pull.number)) stacks.push(climb(pull));
  const latest = (stack: OpenStack) => stack.reduce((last, pull) => (pull.updated > last ? pull.updated : last), "");
  return stacks.sort((a, b) => latest(b).localeCompare(latest(a)) || b[0]!.number - a[0]!.number);
};

/** The review tickets of each open pull request, by its number, in the
 *  order they were filed: the pull request a ticket's link names, else the
 *  one of its branch. A ticket whose link names a pull request that is not
 *  open is of none. */
export const ticketsOfPulls = (pulls: ReadonlyArray<HostOpenPull>, reviewed: ReadonlyArray<ReviewedCode>): ReadonlyMap<number, ReadonlyArray<string>> => {
  const found = new Map<number, Array<ReviewedCode>>();
  for (const code of reviewed) {
    const pull = code.pull !== undefined ? pulls.find((each) => each.number === code.pull) : code.branch ? pulls.find((each) => each.branch === code.branch) : undefined;
    if (pull) found.set(pull.number, [...(found.get(pull.number) ?? []), code]);
  }
  return new Map(
    [...found].map(([number, codes]) => [
      number,
      codes.sort((a, b) => (a.filedAt ?? 0) - (b.filedAt ?? 0) || (a.ticketId < b.ticketId ? -1 : a.ticketId > b.ticketId ? 1 : 0)).map((code) => code.ticketId),
    ]),
  );
};

/** What a pull request waits on, in one word: a draft; the host's verdict;
 *  failing checks; a review asked of the reader; else waiting. */
export const stateOf = (pull: HostOpenPull): PullState =>
  pull.draft
    ? "draft"
    : pull.decision === "changes requested"
      ? "changes requested"
      : pull.checks === "failing"
        ? "checks failing"
        : pull.decision === "approved"
          ? "approved"
          : pull.asked
            ? "review"
            : "waiting";
