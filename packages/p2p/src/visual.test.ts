import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { emptyReview, mergeReview, ReviewContext } from "./review";
import { visualProblems, type ReviewVisual } from "./visual";

const decode = Schema.decodeUnknownSync(ReviewContext);

// The fork's Disagree, as its author's AI drew it: a screen in three
// moments and the tool behind it.
const disagree: ReviewVisual = {
  achieves: "A reader says a fork should have gone another way; its author sees it.",
  parts: [
    {
      kind: "screen",
      title: "Disagree with a fork",
      decision: "d1",
      moments: [
        { name: "A fork", shows: [{ kind: "option", label: "A list of cards", picked: true, mark: "Taken" }, { kind: "option", label: "A graph of cards", button: "Disagree", pressed: true }] },
        { name: "Writing why", after: "Disagree", shows: [{ kind: "field", label: "Which option, and why?", button: "Send", lit: true }] },
        { name: "Yours", after: "Send", shows: [{ kind: "option", label: "A graph of cards", mark: "Yours", lit: true }] },
      ],
    },
  ],
};

describe("a review's Visual", () => {
  it("stays through the author's later amendments, goes with null, and a review stored without one still reads", () => {
    const drawn = mergeReview({ ...emptyReview("t1", "k", "alice"), decisions: [{ id: "d1", what: "Disagree", where: [] }] }, { visual: disagree }, 1);
    expect(decode(drawn).visual).toEqual(disagree);
    expect(mergeReview(drawn, { summary: "later", decisions: [{ id: "d1", what: "Disagree on an option", where: [] }] }, 2).visual).toEqual(disagree);
    expect(mergeReview(drawn, { visual: null }, 3).visual).toBeUndefined();
    expect(decode({ ticketId: "t1", author: "k", authorName: "alice", summary: "s", decisions: [], forks: [], ts: 1 }).visual).toBeUndefined();
  });

  it("survives a rewrite by a build that does not know it", () => {
    // what a newer build stored, read by this one as a field it has never heard of
    const stored = { ticketId: "t1", author: "k", authorName: "alice", summary: "s", decisions: [], forks: [], ts: 1, later: { drawn: true } };
    const rewritten = mergeReview(decode(stored), { summary: "amended" }, 2);
    expect(decode(JSON.parse(JSON.stringify(rewritten)))).toMatchObject({ summary: "amended", later: { drawn: true } });
  });

  it("is refused past its limits, for a decision the review lacks, or for a moment no action reaches", () => {
    expect(visualProblems(disagree, new Set(["d1"]))).toEqual([]);
    const [screen] = disagree.parts;
    if (screen?.kind !== "screen") throw new Error("the example is a screen");
    const wrong: ReviewVisual = {
      achieves: "x".repeat(101),
      parts: [{ ...screen, decision: "d9", moments: [...screen.moments, { name: "Lost", shows: [] }, { name: "Fifth", after: "Again", shows: [] }] }],
    };
    // achieves too long, d9 not on the review, five moments, the fourth with no action
    expect(visualProblems(wrong, new Set(["d1"]))).toHaveLength(4);
  });
});
