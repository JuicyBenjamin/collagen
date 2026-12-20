import { describe, expect, it } from "vitest";
import type { ReviewContext } from "@collagen/p2p";
import { reviewGaps, reviewHeadline, reviewRows, ticketTitleGap, unitTitleGap } from "./review";

const full = {
  summary: "the opening animation",
  decisions: [{ title: "A logo worth a look", what: "pure frame functions", userReason: "she said make it look cool", where: ["src/lib/logoFrame.ts:60"] }],
  forks: [{ at: "src/components/Logo/Logo.tsx:87", chose: "setInterval 30 fps", instead: "the Timeline animator", reason: "no dependency, and testable" }],
};

const record: ReviewContext = {
  ticketId: "t1",
  author: "k-alice",
  authorName: "alice",
  summary: "the opening animation",
  branch: "opening",
  base: "main",
  link: "https://github.com/o/r/pull/22",
  decisions: [
    { id: "d1", what: "pure frame functions", userReason: "make it look cool", agentReason: "testable frame by frame", where: ["src/lib/logoFrame.ts:60"] },
    { id: "d2", what: "hold a fast boot", userReason: "fine if it takes longer for animation", where: ["src/lib/opening.ts:14"] },
  ],
  forks: [{ id: "f1", at: "src/components/Logo/Logo.tsx:87", chose: "setInterval", instead: "the Timeline animator", reason: "one less dependency", by: "agent" }],
  ts: 10,
};

describe("what a review must carry", () => {
  it("a complete one passes", () => {
    expect(reviewGaps(full, false)).toBe(null);
  });

  it("no summary, no decisions: refused with what to go and do", () => {
    expect(reviewGaps({ ...full, summary: " " }, false)).toMatch(/^failed: pass a summary/);
    expect(reviewGaps({ ...full, decisions: [] }, false)).toMatch(/take them from it/);
  });

  it("a decision with no reason at all is refused, naming which", () => {
    const gap = reviewGaps({ ...full, decisions: [{ title: "A logo worth a look", what: "pure frame functions", where: [] }] }, false);
    expect(gap).toMatch(/decision 1 \("pure frame functions"\) has no reason/);
    // one of the two reasons is enough
    expect(reviewGaps({ ...full, decisions: [{ title: "x", what: "x", agentReason: "mine", where: ["a.ts"] }] }, false)).toBe(null);
  });

  it("a review's decision points at the code it shaped, or is refused", () => {
    expect(reviewGaps({ ...full, decisions: [{ title: "Links, not open()", what: "triggers render as links", agentReason: "cmd-click works", where: [] }] }, false)).toMatch(/decision 1 \("triggers render as links"\) has no 'where'/);
    // a revision of a decision keeps its pointers when it names none
    expect(reviewGaps({ decisions: [{ id: "d1", title: "x", what: "x", agentReason: "mine" }] }, true)).toBe(null);
    // a plan's thoughts may come before any code
    expect(reviewGaps({ ...full, decisions: [{ title: "x", what: "x", agentReason: "mine", where: [] }] }, false, "plan")).toBe(null);
  });

  it("a review's summary is a headline: a sentence or two, not the build", () => {
    const essay = "On TypeScript and JavaScript files of a review, rest on a word for its type and click it to peek its declaration inline under the line, for the branch's code and for packages alike, with a pinned checker.";
    expect(reviewGaps({ ...full, summary: essay }, false)).toMatch(/summary is \d+ characters .* 200 at most/);
    expect(reviewGaps({ summary: essay }, true)).toMatch(/200 at most/);
    expect(reviewGaps({ ...full, summary: "See an imported function's type without leaving the review." }, false)).toBe(null);
    // a plan's summary is its thinking in a paragraph: not held to it
    expect(reviewGaps({ ...full, summary: essay }, false, "plan")).toBe(null);
  });

  it("every decision has a title, and a title is a headline, not a sentence", () => {
    expect(reviewGaps({ ...full, decisions: [{ title: " ", what: "pure frame functions", agentReason: "mine", where: [] }] }, false)).toMatch(/decision 1 \("pure frame functions"\) has no 'title'/);
    const long = "Pure frame functions so that every frame of the logo can be tested without a terminal";
    expect(reviewGaps({ ...full, decisions: [{ title: long, what: "pure frame functions", agentReason: "mine", where: [] }] }, false)).toMatch(/title is \d+ characters .* 60 at most/);
  });

  it("a fork needs both options, a reason, and a pointer", () => {
    expect(reviewGaps({ ...full, forks: [{ ...full.forks[0]!, at: "" }] }, false)).toMatch(/point at the code/);
    expect(reviewGaps({ ...full, forks: [{ ...full.forks[0]!, instead: "" }] }, false)).toMatch(/both options/);
    expect(reviewGaps({ ...full, forks: [{ ...full.forks[0]!, reason: "" }] }, false)).toMatch(/has no 'reason'/);
  });

  it("an amendment may be forks alone, but not empty", () => {
    expect(reviewGaps({ forks: full.forks }, true)).toBe(null);
    expect(reviewGaps({}, true)).toMatch(/nothing to amend/);
  });
});

describe("reading a review back", () => {
  it("the headline says where the code is and how many decisions came with it", () => {
    expect(reviewHeadline(record)).toBe("opening → main · https://github.com/o/r/pull/22 · 2 decisions · 1 fork");
    // on a terminal row the link would truncate the counts away
    expect(reviewHeadline(record, { link: false })).toBe("opening → main · 2 decisions · 1 fork");
  });

  it("everything, by default", () => {
    const rows = reviewRows(record);
    expect(rows.decisions.map((decision) => decision.id)).toEqual(["d1", "d2"]);
    expect(rows.decisions[0]?.userReason).toBe("make it look cool");
    expect(rows.forks[0]?.at).toBe("src/components/Logo/Logo.tsx:87");
  });

  it("or only the part about something — a file, or a phrase the reader used", () => {
    const byFile = reviewRows(record, "opening.ts");
    expect(byFile.decisions.map((decision) => decision.id)).toEqual(["d2"]);
    expect(byFile.forks).toEqual([]);
    expect(byFile.review.matched).toBe("1 of 2 decisions, 0 of 1 forks");
    expect(reviewRows(record, "Timeline").forks.map((fork) => fork.id)).toEqual(["f1"]);
    expect(reviewRows(record, "look cool").decisions.map((decision) => decision.id)).toEqual(["d1"]);
  });

  it("names what guided a decision, and finds it by that name", () => {
    const guided = { ...record, decisions: [{ ...record.decisions[0]!, guidedBy: ["skill: frontend-design", "CLAUDE.md"] }, record.decisions[1]!] };
    expect(reviewRows(guided).decisions.map((decision) => decision.guidedBy)).toEqual(["skill: frontend-design, CLAUDE.md", ""]);
    expect(reviewRows(guided, "claude.md").decisions.map((decision) => decision.id)).toEqual(["d1"]);
  });
});

describe("a unit's title", () => {
  it("says what the unit achieves, never a file or a path, with a line beneath", () => {
    for (const title of ["Mcp.ts", "apps/cli/src", "export.ts · use.ts", "page.tsx, page.test.tsx"]) expect(unitTitleGap(title, "x")).toMatch(/titled by a file/);
    for (const title of ["Big exports finish", "Node.js upgrade", "v1.2 release notes", "page.tsx tweaks"]) expect(unitTitleGap(title, "x")).toBeNull();
    expect(unitTitleGap("Big exports finish", " ")).toMatch(/no 'what'/);
  });
});

describe("a ticket's title", () => {
  it("is required, and a headline: a few words, 60 characters at most", () => {
    expect(ticketTitleGap(undefined)).toMatch(/pass a 'title'/);
    expect(ticketTitleGap("  ")).toMatch(/pass a 'title'/);
    expect(ticketTitleGap("x".repeat(61))).toMatch(/title is 61 characters/);
    expect(ticketTitleGap("Streamed export")).toBeNull();
  });

  it("is one line: a break or a control character would take rows of the list", () => {
    expect(ticketTitleGap("First line\nSecond line")).toMatch(/more than one line/);
    expect(ticketTitleGap("tab\there")).toMatch(/more than one line/);
    expect(ticketTitleGap("a\u2028b")).toMatch(/more than one line/);
    expect(ticketTitleGap("  Streamed export\n")).toBeNull();
  });
});
