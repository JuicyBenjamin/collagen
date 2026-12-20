import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { emptyReview, mergeReview, ReviewContext } from "./review";
import { visualProblems, type ReviewVisual } from "./visual";

const decode = Schema.decodeUnknownSync(ReviewContext);

// The fork's Disagree, as its author's AI wrote it: the fork as it was,
// what it lacked, and the change, every label in the code in its 'file'.
const composer =
  "apps/review-web/src/components/Page/components/Diff/components/Body/components/Timeline/components/Point/components/Composer.tsx";
const fork = {
  location: "A fork in a review's Timeline",
  title: "Which layout engine?",
  items: [
    { text: "ELK", badge: "Taken" },
    { text: "Our own", badge: "Not taken" },
  ],
};
const disagree: ReviewVisual = {
  context: {
    summary: "A reviewer reads the options an author weighed at each fork.",
    example: fork,
  },
  problem: {
    summary: "A reviewer who finds another option better has nowhere to say so.",
    source: "goal",
    missingItems: ["A way to disagree"],
  },
  solution: {
    summary: "An option not taken gets a Disagree button that adds the reason to the review.",
    example: { ...fork, items: [...fork.items, { text: "Disagree", change: "added" }] },
    flows: [
      {
        title: "Disagree with a fork",
        location: "On a fork in a review's Timeline",
        decision: "d1",
        steps: [
          {
            element: {
              description: "A choice the author made between options",
              label: "Not taken",
              example: {
                title: "Which layout engine?",
                items: [
                  { text: "ELK", badge: "Taken" },
                  { text: "Our own", badge: "Not taken", highlighted: true },
                ],
              },
              file: "apps/review-web/src/components/Page/components/Diff/components/Fork.tsx",
            },
            action: { description: "Button", label: "Disagree", file: composer },
            result: {
              description: "A text field opens",
              label: "Which option, and why?",
              file: composer,
            },
          },
          {
            element: { description: "Text field", label: "Which option, and why?", file: composer },
            action: { description: "Button", label: "Add to review", file: composer },
            result: {
              description: "The comment is added to the review",
              label: "In your review",
              file: "apps/review-web/src/components/Page/components/Diff/components/Body/components/Timeline/components/Point/components/Branch.tsx",
            },
          },
        ],
        failures: [
          {
            step: 2,
            cause: "Nothing written",
            result: "The button stays disabled",
            file: composer,
          },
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
    const [use] = solution.flows ?? [];
    if (use === undefined) throw new Error("the example has a use");
    const [step] = use.steps;
    if (step === undefined) throw new Error("the example has a step");
    const wrong: ReviewVisual = {
      ...disagree,
      solution: {
        ...solution,
        summary: "The fork's screen shows d1",
        flows: [
          {
            ...use,
            steps: [{ ...step, result: step.element }],
            failures: [{ ...use.failures![0]!, step: 3 }],
          },
        ],
      },
    };
    // "screen" and "d1" are how it is drawn, step 1 gets what it saw, step 3 is not there
    expect(visualProblems(wrong, new Set(["d1"]))).toHaveLength(3);
    // a thing named alone, with no example of it, and a problem the task never stated
    const { example: _, ...bare } = step.element;
    expect(
      visualProblems(
        {
          ...disagree,
          problem: { ...disagree.problem, source: "d9" },
          solution: {
            ...solution,
            flows: [{ ...use, steps: [{ ...step, element: bare }, ...use.steps.slice(1)] }],
          },
        },
        new Set(["d1"]),
      ),
    ).toHaveLength(2);
    // a problem not marked on its context, a context that already has the change, a solution that marks nothing
    expect(
      visualProblems(
        {
          context: { ...disagree.context, example: solution.example },
          problem: { summary: disagree.problem.summary, source: "goal" },
          solution: { summary: solution.summary, example: fork, flows: solution.flows },
        },
        new Set(["d1"]),
      ),
    ).toHaveLength(3);
    const author = {
      context: {
        summary: "An author writes tests by habit.",
        example: { location: "A repository's skills", items: [{ text: "say-less" }] },
      },
      problem: {
        summary: "Tests are written that guard nothing.",
        source: "goal",
        missingItems: ["What earns a test"],
      },
    };
    const guide = {
      summary: "A skill says what earns a test.",
      example: {
        location: "A repository's skills",
        items: [{ text: "say-less" }, { text: "testing", change: "added" as const }],
      },
    };
    // a change no block fits is never refused: the block it needs is its Visual
    const gap = {
      item: "The testing guideline",
      reason: "it is docs: nothing runs differently",
      block: {
        name: "Guidance",
        description: "a rule an author follows, and what it rules out",
        fields: ["rule", "rules out", "where it applies"],
      },
    };
    expect(
      visualProblems({ ...author, solution: { ...guide, unsupported: [gap] } }, new Set()),
    ).toEqual([]);
    // a block filled to fit is caught: "same as before" pads a permission
    expect(
      visualProblems(
        {
          ...author,
          solution: {
            ...guide,
            permissions: [
              {
                title: "Who writes tests",
                action: { description: "Button", label: "Disagree", file: "x.tsx" },
                before: "same as before",
                after: "whoever writes the code",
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
