import type { PullStack, PullState } from "./data";

/** Which of a project's open pull requests are shown: all of them, those
 *  the reader is asked to review, or the reader's own. */
export type PullFilter = "all" | "asked" | "mine";

/** The stacks a filter keeps, a stack by any of its parts. A draft is left
 *  out unless collagen has a review ticket for it, or `drafts` asks for
 *  them: a stack only when every part is such a draft. `hidden` counts the
 *  stacks left out so. */
export const pullsShown = (stacks: ReadonlyArray<PullStack>, filter: PullFilter, drafts: boolean): { readonly stacks: ReadonlyArray<PullStack>; readonly hidden: number } => {
  const kept = stacks.filter((stack) => filter === "all" || stack.pulls.some((pull) => (filter === "asked" ? pull.asked : pull.mine)));
  const quiet = (stack: PullStack) => !drafts && stack.pulls.every((pull) => pull.draft && pull.reviews.length === 0);
  return { stacks: kept.filter((stack) => !quiet(stack)), hidden: kept.filter(quiet).length };
};

/** What a stack waits on, in one word: a review asked of the reader first,
 *  then changes asked or checks failing on any part; approved once every
 *  part is, a draft while every part is; else waiting. */
export const stackState = (stack: PullStack): PullState => {
  const parts = stack.pulls;
  if (parts.some((pull) => pull.state === "review")) return "review";
  if (parts.some((pull) => pull.state === "changes requested")) return "changes requested";
  if (parts.some((pull) => pull.state === "checks failing")) return "checks failing";
  if (parts.every((pull) => pull.state === "approved")) return "approved";
  if (parts.every((pull) => pull.state === "draft")) return "draft";
  return "waiting";
};
