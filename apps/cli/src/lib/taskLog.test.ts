import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { describe, expect, it } from "vitest";
import { decisionsOf, logDecision, mergeReview, emptyReview, mergeTicket, reviewFromLog, Ticket, type LoggedDecision } from "@collagen/p2p";
import type { Frame, Row } from "@collagen/review-web/canvasData";
import { codeBetween, designOfRow, momentOf } from "./taskLog";

const git = (cwd: string, ...args: Array<string>) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

const ALICE = "a".repeat(64);
const BOB = "b".repeat(64);

const task: Ticket = {
  id: "t1",
  project: "shop",
  title: "Checkout in one step",
  goal: "pay from the cart",
  createdBy: ALICE,
  kind: "task",
  structureAt: 1,
  updatedAt: 1,
  steps: [{ id: "s1", owner: ALICE, intent: "build", description: "build it", needs: [], status: "suspended", updatedAt: 1 }],
};

const row: Row = { id: "row-1", label: "B2", title: "One page", basedOn: [], by: { name: "Benjamin" }, at: "2026-12-19T10:00:00Z" };
const frame: Frame = { id: "frame-1", row: "row-1", order: 0, name: "Cart", device: "desktop", theme: "light", html: "<main><button>Pay</button></main>", by: { name: "Benjamin" }, at: "2026-12-19T10:00:00Z" };

describe("a task is the log of its work", () => {
  it("logs decisions with the code and design of their moment, merges the same in any order, and the review carries them", async () => {
    // the work starts: the working tree as it stands is where its code is measured from
    const repo = mkdtempSync(join(tmpdir(), "collagen-tasklog-"));
    git(repo, "init", "-q", "-b", "main");
    git(repo, "config", "user.email", "t@example.com");
    git(repo, "config", "user.name", "t");
    writeFileSync(join(repo, "cart.ts"), "one\ntwo\nthree\nfour\n");
    writeFileSync(join(repo, "old.ts"), "gone\n");
    git(repo, "add", "-A");
    git(repo, "commit", "-q", "-m", "start");
    const start = (await Effect.runPromise(momentOf(repo)))!;

    // alice changes two lines, adds a file and removes one — uncommitted, the index untouched
    writeFileSync(join(repo, "cart.ts"), "one\nTWO\nTHREE\nfour\n");
    writeFileSync(join(repo, "pay.ts"), "a\nb\n");
    execFileSync("rm", [join(repo, "old.ts")]);
    const first = (await Effect.runPromise(momentOf(repo)))!;
    const firstCode = await Effect.runPromise(codeBetween(repo, start.tree, first));
    expect(firstCode?.files).toEqual([
      { file: "cart.ts", lines: [{ from: 2, to: 3 }] },
      { file: "old.ts", lines: [] },
      { file: "pay.ts", lines: [{ from: 1, to: 2 }] },
    ]);
    expect(git(repo, "status", "--porcelain")).toBe("M cart.ts\n D old.ts\n?? pay.ts");

    // the next decision's code is only what moved after the first
    writeFileSync(join(repo, "cart.ts"), "one\nTWO\nTHREE\n");
    const second = (await Effect.runPromise(momentOf(repo)))!;
    const secondCode = await Effect.runPromise(codeBetween(repo, first.tree, second));
    expect(secondCode?.files).toEqual([{ file: "cart.ts", lines: [{ from: 4, to: 4 }] }]);

    // the design is what the conversation last read: a frame, and a spot on it with no name of its own
    const canvas = { id: "canvas-1", ticket: "proposal-1", rows: [row], frames: [frame], parts: [], measureOf: () => undefined };
    const design = designOfRow(canvas, row, frame, "read", { path: "0.0", name: "button", label: "Pay" });
    expect({ ...design, version: undefined }).toEqual({ canvas: "canvas-1", ticket: "proposal-1", row: "B2", rowId: "row-1", frame: "Cart", frameId: "frame-1", version: undefined, spot: { path: "0.0", name: "button", label: "Pay" }, handle: "B2/Cart/pay", how: "read" });

    const decided: LoggedDecision = { id: "e1", step: "s1", by: ALICE, at: 10, title: "Pay from the cart", what: "The cart pays without a second page", userReason: "one step, as drawn", code: firstCode!, design };
    const forked: LoggedDecision = { id: "e2", step: "s1", by: ALICE, at: 20, title: "Totals stay", what: "Keep the totals line", instead: ["drop it"], decidedBy: "user", agentReason: "the person kept it", code: secondCode!, design, departs: "the drawing has no totals" };
    const bobs: LoggedDecision = { id: "e3", by: BOB, at: 15, title: "Copy says Pay", what: "The button reads Pay", agentReason: "matches the frame" };

    // three copies of the task, each with what its writer logged, merged in every order and grouping
    const aliceFirst = logDecision(task, [decided]) as Ticket;
    const aliceBoth = logDecision(aliceFirst, [forked]) as Ticket;
    const bobsCopy = logDecision(task, [bobs]) as Ticket;
    const copies = [aliceFirst, aliceBoth, bobsCopy];
    const results = [
      [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
    ].flatMap(([first, second, third]) => [
      mergeTicket(mergeTicket(copies[first!]!, copies[second!]!), copies[third!]!),
      mergeTicket(copies[first!]!, mergeTicket(copies[second!]!, copies[third!]!)),
    ]);
    for (const merged of results) expect(merged).toEqual(results[0]);
    expect(results[0]!.log!.map((entry) => entry.id)).toEqual(["e1", "e3", "e2"]);

    // a copy from before the log existed still decodes, and merging it keeps the log
    const stored = Schema.decodeUnknownSync(Ticket)(JSON.parse(JSON.stringify(task)));
    expect(mergeTicket(stored, results[0]!).log).toEqual(results[0]!.log);

    // the review asked under the task takes its decisions and forks from the log, each naming its entry
    const all = new Map([[task.id, results[0]!], ["r1", { ...task, id: "r1", kind: "review" as const, from: ["t1"], steps: [] }]]);
    const review = mergeReview(emptyReview("r1", ALICE, "Alice"), reviewFromLog(results[0]!.log!, undefined), 30);
    expect(review.decisions.map(({ id, where, logged }) => ({ id, where, logged }))).toEqual([
      { id: "d1", where: ["cart.ts:2-3", "old.ts", "pay.ts:1-2"], logged: "e1" },
      { id: "d2", where: [], logged: "e3" },
    ]);
    expect(review.forks.map(({ id, at, chose, instead, by, logged }) => ({ id, at, chose, instead, by, logged }))).toEqual([{ id: "f1", at: "cart.ts:4", chose: "Keep the totals line", instead: "drop it", by: "user", logged: "e2" }]);

    // asked again with one more decision on the log: the same ids, and the new one after them
    const more = logDecision(results[0]!, [{ id: "e4", by: ALICE, at: 40, title: "Errors inline", what: "Card errors show by the field", agentReason: "fewer pages" }]) as Ticket;
    const again = mergeReview(review, reviewFromLog(more.log!, review), 50);
    expect(again.decisions.map(({ id, logged }) => `${id}:${logged}`)).toEqual(["d1:e1", "d2:e3", "d3:e4"]);

    // alice rewrites her first decision's words: every peer keeps the rewrite whichever copy came first, and the review shows it under the same id
    const rewritten = logDecision(more, [{ ...decided, what: "Pay in the cart", revised: 60 }]) as Ticket;
    expect(mergeTicket(rewritten, more)).toEqual(mergeTicket(more, rewritten));
    const reread = mergeReview(again, reviewFromLog(mergeTicket(rewritten, more).log!, again), 70);
    expect(reread.decisions.map(({ id, what }) => `${id}:${what}`)).toEqual(["d1:Pay in the cart", "d2:The button reads Pay", "d3:Card errors show by the field"]);

    // the one read the review page builds on: in order, each with its code moment and its design
    const read = decisionsOf(all.get("r1")!, all, [review]);
    expect(read.task).toBe("t1");
    expect(read.decisions.map((decision) => ({ id: decision.id, reviewId: decision.reviewId, tree: decision.code.tree, files: decision.code.files.length, design: decision.design?.handle, deviation: decision.deviation }))).toEqual([
      { id: "e1", reviewId: "d1", tree: first.tree, files: 3, design: "B2/Cart/pay", deviation: undefined },
      { id: "e3", reviewId: "d2", tree: undefined, files: 0, design: undefined, deviation: undefined },
      { id: "e2", reviewId: "f1", tree: second.tree, files: 1, design: "B2/Cart/pay", deviation: "the drawing has no totals" },
    ]);
  });
});
