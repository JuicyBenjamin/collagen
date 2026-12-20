import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { emptyReview, mergeReview, ReviewContext } from "./review";
import { visualProblems, type ReviewVisual } from "./visual";

const decode = Schema.decodeUnknownSync(ReviewContext);

// The fork's Disagree, as its author's AI drew it: the option, the press,
// the field, and what the reader's take becomes.
const disagree: ReviewVisual = {
  achieves: "A reader says a fork should have gone another way; its author sees it.",
  parts: [
    {
      title: "Disagree with a fork",
      decision: "d1",
      nodes: [
        { id: "fork", kind: "element", label: "A fork's options" },
        { id: "option", kind: "element", label: "A graph of cards", in: "fork" },
        { id: "press", kind: "action", label: "Disagree", change: "new" },
        { id: "why", kind: "element", label: "Which option, and why?", change: "new" },
        { id: "sent", kind: "state", label: "Yours, on the fork" },
      ],
      links: [
        { from: "start", to: "option" },
        { from: "option", to: "press" },
        { from: "press", to: "why" },
        { from: "why", to: "sent", label: "Send" },
        { from: "sent", to: "end" },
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

  it("is refused past its limits, for a decision the review lacks, or a node or holder that is not there", () => {
    expect(visualProblems(disagree, new Set(["d1"]))).toEqual([]);
    const [part] = disagree.parts;
    if (part === undefined) throw new Error("the example has a part");
    const wrong: ReviewVisual = {
      achieves: "x".repeat(101),
      parts: [{ ...part, decision: "d9", nodes: [...part.nodes, { id: "lost", kind: "state", label: "Lost", in: "press" }], links: [...part.links, { from: "sent", to: "nowhere" }] }],
    };
    // achieves too long, d9 not on the review, held by an action, a link to nothing
    expect(visualProblems(wrong, new Set(["d1"]))).toHaveLength(4);
  });
});
