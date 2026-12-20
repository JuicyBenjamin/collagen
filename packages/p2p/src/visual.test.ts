import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { emptyReview, mergeReview, ReviewContext } from "./review";
import { visualProblems, type ReviewVisual } from "./visual";

const decode = Schema.decodeUnknownSync(ReviewContext);

// The fork's Disagree, as its author's AI wrote it: the fork as it was,
// what it lacked, and the change, every label in the code at its 'at'.
const composer =
  "apps/review-web/src/components/Page/components/Diff/components/Body/components/Timeline/components/Point/components/Composer.tsx";
const fork = {
  where: "A fork in a review's Timeline",
  title: "Which layout engine?",
  rows: [
    { text: "ELK", tag: "Taken" },
    { text: "Our own", tag: "Not taken" },
  ],
};
const disagree: ReviewVisual = {
  context: { says: "A reviewer reads the options an author weighed at each fork.", place: fork },
  problem: {
    says: "A reviewer who finds another option better has nowhere to say so.",
    from: "goal",
    missing: ["A way to disagree"],
  },
  solution: {
    says: "An option not taken gets a Disagree button that adds the reason to the review.",
    place: { ...fork, rows: [...fork.rows, { text: "Disagree", change: "added" }] },
    uses: [
      {
        title: "Disagree with a fork",
        where: "On a fork in a review's Timeline",
        decision: "d1",
        steps: [
          {
            element: {
              is: "A choice the author made between options",
              label: "Not taken",
              example: {
                title: "Which layout engine?",
                rows: [
                  { text: "ELK", tag: "Taken" },
                  { text: "Our own", tag: "Not taken", here: true },
                ],
              },
              at: "apps/review-web/src/components/Page/components/Diff/components/Fork.tsx",
            },
            action: { is: "Button", label: "Disagree", at: composer },
            result: { is: "A text field opens", label: "Which option, and why?", at: composer },
          },
          {
            element: { is: "Text field", label: "Which option, and why?", at: composer },
            action: { is: "Button", label: "Add to review", at: composer },
            result: {
              is: "The comment is added to the review",
              label: "In your review",
              at: "apps/review-web/src/components/Page/components/Diff/components/Body/components/Timeline/components/Point/components/Branch.tsx",
            },
          },
        ],
        fails: [
          { on: 2, when: "Nothing written", shows: "The button stays disabled", at: composer },
        ],
      },
    ],
  },
};

describe("a review's Visual", () => {
  it("stays through the author's later amendments, goes with null, and a review stored without one still reads", () => {
    const drawn = mergeReview(
      {
        ...emptyReview("t1", "k", "alice"),
        decisions: [{ id: "d1", what: "Disagree", where: [] }],
      },
      { visual: disagree },
      1,
    );
    expect(decode(drawn).visual).toEqual(disagree);
    expect(
      mergeReview(
        drawn,
        { summary: "later", decisions: [{ id: "d1", what: "Disagree on an option", where: [] }] },
        2,
      ).visual,
    ).toEqual(disagree);
    expect(mergeReview(drawn, { visual: null }, 3).visual).toBeUndefined();
    expect(
      decode({
        ticketId: "t1",
        author: "k",
        authorName: "alice",
        summary: "s",
        decisions: [],
        forks: [],
        ts: 1,
      }).visual,
    ).toBeUndefined();
  });

  it("survives a rewrite by a build that does not know it", () => {
    // what a newer build stored, read by this one as a field it has never heard of
    const stored = {
      ticketId: "t1",
      author: "k",
      authorName: "alice",
      summary: "s",
      decisions: [],
      forks: [],
      ts: 1,
      later: { drawn: true },
    };
    const rewritten = mergeReview(decode(stored), { summary: "amended" }, 2);
    expect(decode(JSON.parse(JSON.stringify(rewritten)))).toMatchObject({
      summary: "amended",
      later: { drawn: true },
    });
  });

  it("is refused for words that describe a thing or the drawing, a step that changes nothing, or a failure on no step", () => {
    expect(visualProblems(disagree, new Set(["d1"]))).toEqual([]);
    const solution = disagree.solution;
    const [use] = solution.uses ?? [];
    if (use === undefined) throw new Error("the example has a use");
    const [step] = use.steps;
    if (step === undefined) throw new Error("the example has a step");
    const wrong: ReviewVisual = {
      ...disagree,
      solution: {
        ...solution,
        says: "The fork's screen shows d1",
        uses: [
          {
            ...use,
            steps: [{ ...step, result: step.element }],
            fails: [{ ...use.fails![0]!, on: 3 }],
          },
        ],
      },
    };
    // "screen" and "d1" are how it is drawn, step 1 gets what it saw, step 3 is not there
    expect(visualProblems(wrong, new Set(["d1"]))).toHaveLength(3);
    // a thing named alone, with no example of it in its place, and a problem the task never stated
    const { example: _, ...bare } = step.element;
    expect(
      visualProblems(
        {
          ...disagree,
          problem: { ...disagree.problem, from: "d9" },
          solution: {
            ...solution,
            uses: [{ ...use, steps: [{ ...step, element: bare }, ...use.steps.slice(1)] }],
          },
        },
        new Set(["d1"]),
      ),
    ).toHaveLength(2);
    // a problem not marked on its context, a context that already has the change, a solution that marks nothing
    expect(
      visualProblems(
        {
          context: { ...disagree.context, place: solution.place },
          problem: { says: disagree.problem.says, from: "goal" },
          solution: { says: solution.says, place: fork, uses: solution.uses },
        },
        new Set(["d1"]),
      ),
    ).toHaveLength(3);
    const author = {
      context: {
        says: "An author writes tests by habit.",
        place: { where: "A repository's skills", rows: [{ text: "say-less" }] },
      },
      problem: {
        says: "Tests are written that guard nothing.",
        from: "goal",
        missing: ["What earns a test"],
      },
    };
    const guide = {
      says: "A skill says what earns a test.",
      place: {
        where: "A repository's skills",
        rows: [{ text: "say-less" }, { text: "testing", change: "added" as const }],
      },
    };
    // a change no block holds is never refused: the block it needs is its Visual
    const missing = {
      part: "The testing guideline",
      why: "it is docs: nothing runs differently",
      block: {
        name: "Guidance",
        shows: "a rule an author follows, and what it rules out",
        slots: ["rule", "rules out", "where it applies"],
      },
    };
    expect(
      visualProblems({ ...author, solution: { ...guide, missing: [missing] } }, new Set()),
    ).toEqual([]);
    // a block filled to fit is caught: "same as before" pads a rule
    expect(
      visualProblems(
        {
          ...author,
          solution: {
            ...guide,
            rules: [
              {
                title: "Who writes tests",
                action: { is: "Button", label: "Disagree", at: "x.tsx" },
                before: "same as before",
                now: "whoever writes the code",
              },
            ],
          },
        },
        new Set(),
      ),
    ).toHaveLength(1);
    expect(visualProblems({ ...author, solution: guide }, new Set())).toHaveLength(1);
  });
});
