import { describe, expect, it } from "vitest";
import { pullsShown } from "@collagen/review-web/pullsShown";
import type { HostOpenPull } from "../services/RepoHost";
import { stacksOf, stateOf, ticketsOfPulls } from "./openPulls";

const pull = (number: number, branch: string, base: string, more: Partial<HostOpenPull> = {}): HostOpenPull => ({
  number,
  url: `https://github.com/o/r/pull/${number}`,
  title: branch,
  state: "open",
  draft: false,
  author: "maja",
  head: `sha${number}`,
  mine: false,
  branch,
  base,
  checks: "passing",
  asked: false,
  updated: `2026-12-0${number % 9}T10:00:00Z`,
  ...more,
});

const numbers = (stacks: ReadonlyArray<ReadonlyArray<HostOpenPull>>) => stacks.map((stack) => stack.map((each) => each.number));

describe("open pull requests", () => {
  it("pull requests built on each other are one stack, bottom first; the rest stand alone, newest first", () => {
    const pulls = [pull(138, "top-bar", "drop-silent", { updated: "2026-12-10T09:00:00Z" }), pull(135, "presence", "main", { updated: "2026-12-08T09:00:00Z" }), pull(137, "drop-silent", "one-list"), pull(136, "one-list", "presence"), pull(74, "schema", "main", { updated: "2026-11-20T09:00:00Z" }), pull(139, "bump", "main", { updated: "2026-12-10T12:00:00Z" })];
    expect(numbers(stacksOf(pulls))).toEqual([[139], [135, 136, 137, 138], [74]]);
  });

  it("two built on the same one share its stack, the older first", () => {
    expect(numbers(stacksOf([pull(12, "b", "a"), pull(11, "c", "a"), pull(10, "a", "main")]))).toEqual([[10, 11, 12]]);
  });

  it("a fork's branch is not built on, whatever its name", () => {
    expect(numbers(stacksOf([pull(2, "feature", "main", { fork: true, updated: "2026-12-02T00:00:00Z" }), pull(3, "next", "feature", { updated: "2026-12-01T00:00:00Z" })]))).toEqual([[2], [3]]);
  });

  it("a review ticket goes by its pull request's number first, else its branch; one naming a closed pull request is of none", () => {
    const pulls = [pull(5, "five", "main"), pull(6, "six", "five")];
    const found = ticketsOfPulls(pulls, [
      { ticketId: "by-number", pull: 6, branch: "five" },
      { ticketId: "by-branch", branch: "five", filedAt: 2 },
      { ticketId: "older", branch: "five", filedAt: 1 },
      { ticketId: "closed-pull", pull: 4, branch: "six" },
    ]);
    expect(Object.fromEntries(found)).toEqual({ 5: ["older", "by-branch"], 6: ["by-number"] });
  });

  it("what a pull request waits on: a draft, then changes asked, failing checks, approval, a review asked of the reader", () => {
    expect([
      stateOf(pull(1, "a", "main", { draft: true, decision: "approved" })),
      stateOf(pull(1, "a", "main", { decision: "changes requested", checks: "failing" })),
      stateOf(pull(1, "a", "main", { checks: "failing", decision: "approved" })),
      stateOf(pull(1, "a", "main", { decision: "approved", asked: true })),
      stateOf(pull(1, "a", "main", { asked: true })),
      stateOf(pull(1, "a", "main")),
    ]).toEqual(["draft", "changes requested", "checks failing", "approved", "review", "waiting"]);
  });

  it("a draft is hidden unless collagen has a review ticket for it, and a stack only when every part is such a draft", () => {
    const part = (number: number, draft: boolean, reviews: number) => ({ number, url: "", title: "", branch: "", author: "", mine: false, draft, asked: false, state: draft ? ("draft" as const) : ("waiting" as const), updated: "", reviews: Array.from({ length: reviews }, (_, index) => ({ id: `r${index}`, name: "", kind: "review" as const, closed: false })) });
    const stacks = [{ pulls: [part(1, true, 0)], chain: [] }, { pulls: [part(2, true, 1)], chain: [] }, { pulls: [part(3, false, 0), part(4, true, 0)], chain: [] }];
    const hidden = pullsShown(stacks, "all", false);
    expect([hidden.stacks.map((stack) => stack.pulls[0]!.number), hidden.hidden]).toEqual([[2, 3], 1]);
    expect(pullsShown(stacks, "all", true).stacks).toHaveLength(3);
  });
});
