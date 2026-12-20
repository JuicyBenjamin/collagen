import { describe, expect, it } from "vitest";
import { Schema } from "effect";
import { claimReview, emptyReview, mergeReview, ReviewContext, strictlySupersedes, supersedes } from "./review";

const base = emptyReview("t1", "k-alice", "alice");

describe("a review's decisions, amended as the work goes on", () => {
  it("the first delta fills it in and numbers what it is given", () => {
    const review = mergeReview(
      base,
      {
        summary: "the opening animation",
        branch: "opening",
        base: "main",
        decisions: [{ what: "pure frame functions", userReason: "make it look cool", where: ["src/lib/logoFrame.ts:60"] }, { what: "no animation library", agentReason: "one less dependency", where: [] }],
        forks: [{ at: "src/components/Logo/Logo.tsx:87", chose: "setInterval 30 fps", instead: "the Timeline animator", reason: "testable", by: "agent" }],
      },
      10,
    );
    expect(review.decisions.map((decision) => decision.id)).toEqual(["d1", "d2"]);
    expect(review.forks.map((fork) => fork.id)).toEqual(["f1"]);
    expect(review.branch).toBe("opening");
    expect(review.ts).toBe(10);
  });

  it("a later delta appends, and a repeated id corrects in place", () => {
    const first = mergeReview(base, { summary: "s", decisions: [{ what: "a", where: [] }] }, 10);
    const second = mergeReview(
      first,
      { link: "https://github.com/o/r/pull/22", decisions: [{ id: "d1", what: "a, as the user then wanted it", userReason: "she said keep it centred", where: ["a.ts:1"] }, { what: "b", where: [] }] },
      20,
    );
    expect(second.decisions.map((decision) => [decision.id, decision.what])).toEqual([
      ["d1", "a, as the user then wanted it"],
      ["d2", "b"],
    ]);
    expect(second.summary).toBe("s"); // not given again: kept
    expect(second.link).toBe("https://github.com/o/r/pull/22");
    expect(second.ts).toBe(20);
  });

  it("a correction replaces the decision, title and all", () => {
    const first = mergeReview(base, { decisions: [{ title: "Exports stream", what: "rows are mapped one at a time", where: [] }] }, 1);
    const fixed = mergeReview(first, { decisions: [{ id: "d1", title: "Big exports finish", what: "rows are mapped as they are read", where: [] }] }, 2);
    expect(fixed.decisions).toEqual([{ id: "d1", title: "Big exports finish", what: "rows are mapped as they are read", where: [] }]);
  });

  it("a decision keeps the skills and agent files that guided it, and a correction can change them", () => {
    const first = mergeReview(base, { decisions: [{ title: "Tokens, not hex", what: "colours from the theme", where: [], guidedBy: ["skill: frontend-design", "CLAUDE.md"] }] }, 1);
    expect(first.decisions[0]?.guidedBy).toEqual(["skill: frontend-design", "CLAUDE.md"]);
    const fixed = mergeReview(first, { decisions: [{ id: "d1", title: "Tokens, not hex", what: "colours from the theme", where: [] }] }, 2);
    expect(fixed.decisions[0]?.guidedBy).toBeUndefined();
  });

  it("shows merge by id like units, and a review without them still decodes", () => {
    const first = mergeReview(base, { shows: [{ title: "Narrow pane", url: "http://localhost:5173/tickets" }, { title: "Export", url: "https://staging.example.com/export" }] }, 1);
    expect(first.shows?.map((show) => `${show.id} ${show.title}`)).toEqual(["s1 Narrow pane", "s2 Export"]);
    const fixed = mergeReview(first, { shows: [{ id: "s2", title: "Export", url: "https://staging.example.com/export?rows=10" }], retireShows: ["s1"] }, 2);
    expect(fixed.shows).toEqual([{ id: "s2", title: "Export", url: "https://staging.example.com/export?rows=10" }]);
    expect(mergeReview(base, { summary: "x" }, 3).shows).toBeUndefined();
    const { shows: _s, ...older } = fixed;
    expect(Schema.decodeUnknownSync(ReviewContext)(older).shows).toBeUndefined();
  });

  it("units merge by id: new ones numbered, a repeated id corrects one, a retired one goes", () => {
    const first = mergeReview(base, { units: [{ title: "Export streams", what: "rows are streamed", where: ["src/export.ts"] }, { title: "Paging", what: "a hundred a page", where: ["src/page.ts"] }] }, 1);
    expect(first.units?.map((unit) => `${unit.id} ${unit.title}`)).toEqual(["u1 Export streams", "u2 Paging"]);
    const fixed = mergeReview(first, { units: [{ id: "u2", title: "Paging by id", what: "paged by id, not offset", where: ["src/page.ts:3"] }], retireUnits: ["u1"] }, 2);
    expect(fixed.units).toEqual([{ id: "u2", title: "Paging by id", what: "paged by id, not offset", where: ["src/page.ts:3"] }]);
    // a unit stored before units had a line beneath the title still decodes, review and all
    const older = Schema.decodeUnknownSync(ReviewContext)({ ...fixed, units: [{ id: "u2", title: "Paging by id", where: ["src/page.ts"] }] });
    expect(older.units?.[0]?.what).toBeUndefined();
    // a group of repeated uses names the unit whose change it applies; given again without it, it is a unit again
    const grouped = mergeReview(fixed, { units: [{ id: "u3", title: "Pages page by id", what: "each list page uses it", where: ["src/a.ts", "src/b.ts"], usesOf: "u2" }] }, 3);
    expect(grouped.units?.[1]?.usesOf).toBe("u2");
    expect(Schema.decodeUnknownSync(ReviewContext)(grouped).units?.[1]?.usesOf).toBe("u2");
    expect(mergeReview(grouped, { units: [{ id: "u3", title: "Pages page by id", what: "each list page uses it", where: ["src/a.ts"] }] }, 4).units?.[1]?.usesOf).toBeUndefined();
    // a review that never named units has none
    expect(mergeReview(base, { summary: "x" }, 3).units).toBeUndefined();
  });

  it("numbering skips ids the author chose itself", () => {
    const review = mergeReview(base, { decisions: [{ id: "d7", what: "x", where: [] }, { what: "y", where: [] }] }, 1);
    expect(review.decisions.map((decision) => decision.id)).toEqual(["d7", "d2"]);
    const more = mergeReview(review, { decisions: [{ what: "z", where: [] }] }, 2);
    expect(more.decisions.map((decision) => decision.id)).toEqual(["d7", "d2", "d3"]);
  });
});

describe("a review built from assumptions", () => {
  it("keeps who wrote the code and what was read, and each guess's basis, through amendments", () => {
    const filed = mergeReview(emptyReview("t", "me", "alice"), {
      summary: "Big exports finish",
      assumed: { author: "octocat", sources: ["PR #7 description", "JIRA-12"] },
      decisions: [{ title: "Stream the rows", what: "rows go out as they are read", agentReason: "probably the timeouts in JIRA-12", basis: "PR description: 'exports time out'", confidence: "high", where: ["src/export.ts:2"] }],
      forks: [{ at: "src/export.ts:2", chose: "a stream", instead: "paging", reason: "fewer round trips", basis: "the code", confidence: "low" }],
    }, 1);
    const amended = mergeReview(filed, { decisions: [{ id: "d2", title: "Pages of 100", what: "a page holds 100 rows", basis: "a constant", confidence: "medium" }] }, 2);
    expect(amended.assumed).toEqual({ author: "octocat", sources: ["PR #7 description", "JIRA-12"] });
    expect(amended.decisions.map((decision) => [decision.id, decision.basis, decision.confidence])).toEqual([
      ["d1", "PR description: 'exports time out'", "high"],
      ["d2", "a constant", "medium"],
    ]);
    expect(amended.forks[0]).toMatchObject({ basis: "the code", confidence: "low" });
    // and it goes over the wire as it is
    expect(Schema.decodeUnknownSync(ReviewContext)(JSON.parse(JSON.stringify(amended)))).toEqual(amended);
  });

  it("a review from before assumptions still decodes, with none", () => {
    const old = { ticketId: "t", author: "me", authorName: "alice", summary: "s", decisions: [{ id: "d1", what: "w", where: [] }], forks: [], ts: 1 };
    const got = Schema.decodeUnknownSync(ReviewContext)(old);
    expect(got.assumed).toBeUndefined();
    expect(got.decisions[0]!.basis).toBeUndefined();
  });
});

describe("the code's author takes an assumed review over", () => {
  const guessed = mergeReview(emptyReview("t", "alice-key", "alice"), {
    summary: "Big exports finish",
    assumed: { author: "octocat", sources: ["PR #7"] },
    decisions: [
      { title: "Stream the rows", what: "rows go out as read", agentReason: "timeouts", basis: "the description", confidence: "high", where: ["src/export.ts:2"] },
      { title: "Pages of 100", what: "a page holds 100 rows", agentReason: "memory", basis: "a constant", confidence: "low", where: ["src/page.ts:2"] },
      { title: "Strings out", what: "rows become strings", agentReason: "simpler", basis: "the map", confidence: "medium", where: ["src/export.ts:2"] },
      { title: "Retry", what: "it retries", agentReason: "flaky", basis: "a loop", confidence: "low", where: [] },
    ],
    forks: [{ at: "src/export.ts:2", chose: "a stream", instead: "paging", reason: "round trips", basis: "the code", confidence: "low" }],
  }, 5);

  it("answers each guess as they say, keeps the unanswered ones guesses, and is theirs from then on", () => {
    const told = claimReview(
      guessed,
      { key: "octo-key", name: "octocat" },
      [
        { id: "d1", verdict: "confirmed" },
        { id: "d2", verdict: "corrected", title: "Pages of 50", what: "a page holds 50 rows", userReason: "the mobile client's memory" },
        { id: "d3", verdict: "wrong", userReason: "strings were a stopgap; objects next" },
        { id: "f1", verdict: "corrected", chose: "a stream", instead: "a job queue", userReason: "no infra for a queue" },
      ],
      { decisions: [{ title: "No auth change", what: "exports keep the session", userReason: "out of scope" }] },
      9,
    );
    expect(told.author).toBe("octo-key");
    expect(told.claimed).toEqual({ guessedBy: "alice-key", guessedByName: "alice", at: 9 });
    expect(told.assumed).toEqual(guessed.assumed);
    const [confirmed, corrected, wrong, unanswered, added] = told.decisions;
    expect(confirmed).toMatchObject({ verdict: "confirmed", basis: "the description" });
    expect(corrected).toMatchObject({ verdict: "corrected", title: "Pages of 50", what: "a page holds 50 rows", userReason: "the mobile client's memory", guess: { what: "a page holds 100 rows", reason: "memory", basis: "a constant" } });
    expect(corrected!.basis).toBeUndefined();
    expect(wrong).toMatchObject({ verdict: "wrong", userReason: "strings were a stopgap; objects next" });
    expect(unanswered!.verdict).toBeUndefined();
    expect(added).toMatchObject({ id: "d5", title: "No auth change", userReason: "out of scope" });
    expect(told.forks[0]).toMatchObject({ verdict: "corrected", instead: "a job queue", reason: "no infra for a queue", by: "user", guess: { what: "a stream over paging" } });
    expect(Schema.decodeUnknownSync(ReviewContext)(JSON.parse(JSON.stringify(told)))).toEqual(told);
  });

  it("a taken-over review beats a guessed one, whatever their clocks say and however they arrive", () => {
    const told = claimReview(guessed, { key: "octo-key", name: "octocat" }, [{ id: "d1", verdict: "confirmed" }], {}, 9);
    const lateGuess = mergeReview(guessed, { decisions: [{ title: "x", what: "y", agentReason: "z", basis: "b", confidence: "low" }] }, 99);
    expect(supersedes(told, lateGuess)).toBe(true);
    expect(supersedes(lateGuess, told)).toBe(false);
    // between two of one kind, the later
    expect(supersedes(lateGuess, guessed)).toBe(true);
    const laterTold = mergeReview(told, { decisions: [{ title: "More", what: "m", userReason: "u" }] }, 12);
    expect(supersedes(laterTold, told)).toBe(true);
    expect(supersedes(told, laterTold)).toBe(false);
    // a told review never filed from guesses is ranked with the taken over
    const plain = mergeReview(emptyReview("t", "k", "n"), { summary: "s", decisions: [{ title: "a", what: "b", userReason: "c" }] }, 1);
    expect(supersedes(plain, lateGuess)).toBe(true);
  });
});

describe("a guess withdrawn", () => {
  it("goes, and its id is never given to another", () => {
    const guess = (title: string) => ({ title, what: title, agentReason: "w", basis: "b", confidence: "low" as const });
    const filed = mergeReview(emptyReview("t", "me", "alice"), { summary: "s", assumed: { author: "octo", sources: ["x"] }, decisions: [guess("one"), guess("two"), guess("three")] }, 1);
    const trimmed = mergeReview(filed, { retireGuesses: ["d3", "d2"] }, 2);
    expect(trimmed.decisions.map((decision) => decision.id)).toEqual(["d1"]);
    expect(trimmed.retired).toEqual(["d3", "d2"]);
    const more = mergeReview(trimmed, { decisions: [guess("four")] }, 3);
    expect(more.decisions.map((decision) => decision.id)).toEqual(["d1", "d4"]);
    expect(Schema.decodeUnknownSync(ReviewContext)(JSON.parse(JSON.stringify(more)))).toEqual(more);
  });
});

describe("reviews of one moment, from different writers", () => {
  const base = mergeReview(emptyReview("t", "a", "alice"), { summary: "s", assumed: { author: "octo", sources: ["x"] }, decisions: [{ title: "g", what: "g", agentReason: "w", basis: "b", confidence: "low" }] }, 5);
  const takenBy = (key: string, name: string) => ({ ...claimReview(base, { key, name }, [{ id: "d1", verdict: "confirmed" }], {}, 7), ts: 9 });
  const versions = [{ ...base, ts: 9 }, takenBy("b", "bob"), takenBy("c", "carol")];
  const apply = (order: ReadonlyArray<ReviewContext>) => order.reduce((kept, review) => (supersedes(review, kept) ? review : kept));
  const orders = (reviews: ReadonlyArray<ReviewContext>): Array<Array<ReviewContext>> =>
    reviews.length <= 1 ? [[...reviews]] : reviews.flatMap((review, index) => orders([...reviews.slice(0, index), ...reviews.slice(index + 1)]).map((rest) => [review, ...rest]));

  it("every peer keeps the same one, in any order", () => {
    const kept = new Set(orders(versions).map((order) => apply(order).author));
    expect(kept.size).toBe(1);
    // and it is a taken-over one, never the guess
    expect([...kept][0]).not.toBe("a");
  });

  it("one replaces the other, never both ways — and a record is not lost to itself", () => {
    const [, byBob, byCarol] = versions;
    expect(supersedes(byBob!, byCarol!) !== supersedes(byCarol!, byBob!)).toBe(true);
    expect(strictlySupersedes(byBob!, byBob!)).toBe(false);
    expect(strictlySupersedes(byBob!, versions[0]!)).toBe(true);
  });
});

describe("an answered guess, edited by its author", () => {
  const guessed = mergeReview(emptyReview("t", "a", "alice"), {
    summary: "s",
    assumed: { author: "octo", sources: ["x"] },
    decisions: [
      { title: "Stream", what: "rows stream", agentReason: "timeouts", basis: "PR", confidence: "high" },
      { title: "Pages", what: "100 a page", agentReason: "memory", basis: "a constant", confidence: "low" },
      { title: "Strings", what: "rows as strings", agentReason: "simple", basis: "the map", confidence: "medium" },
    ],
  }, 1);
  const told = claimReview(guessed, { key: "o", name: "octo" }, [
    { id: "d1", verdict: "confirmed" },
    { id: "d2", verdict: "corrected", title: "Fifty", what: "50 a page", userReason: "the phone" },
    { id: "d3", verdict: "wrong", userReason: "objects next" },
  ], {}, 2);

  it("keeps its answer, and the guess a correction replaced", () => {
    const edited = mergeReview(told, { decisions: [{ id: "d2", title: "Fifty", what: "50 a page, on phones", userReason: "the phone's memory" }] }, 3);
    expect(edited.decisions[1]).toMatchObject({ verdict: "corrected", what: "50 a page, on phones", guess: { what: "100 a page", reason: "memory", basis: "a constant" } });
  });

  it("a confirmed or wrong guess edited to say something else becomes a correction, the old words kept", () => {
    const edited = mergeReview(told, { decisions: [{ id: "d1", title: "Stream", what: "rows stream, in batches", userReason: "timeouts and memory" }, { id: "d3", title: "Objects", what: "rows as objects", userReason: "next release" }] }, 3);
    expect(edited.decisions[0]).toMatchObject({ verdict: "corrected", guess: { what: "rows stream", reason: "timeouts", basis: "PR" } });
    expect(edited.decisions[0]!.basis).toBeUndefined();
    expect(edited.decisions[2]).toMatchObject({ verdict: "corrected", guess: { what: "rows as strings" } });
  });

  it("…and one given again as it was keeps its verdict", () => {
    const again = mergeReview(told, { decisions: [{ id: "d1", title: "Stream", what: "rows stream", userReason: "yes, timeouts" }] }, 3);
    expect(again.decisions[0]).toMatchObject({ verdict: "confirmed", basis: "PR", userReason: "yes, timeouts" });
  });
});
