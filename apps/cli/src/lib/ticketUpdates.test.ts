import { describe, expect, it } from "vitest";
import { deriveThreadId, stepThreadId, type ReviewComment, type RoomMessage, type Ticket } from "@collagen/p2p";
import { answeredInvestigations, isParticipant, myThreadFor, stepChanges, stepInputs, stepUpdateText } from "./ticketUpdates";

const ALICE = "a".repeat(64);
const BOB = "b".repeat(64);
const CAROL = "c".repeat(64);
const DAVE = "d".repeat(64);

const ticket: Ticket = {
  id: "t1",
  project: "sandbox",
  goal: "fix NaN",
  createdBy: ALICE,
  structureAt: 1,
  kind: "task",
  updatedAt: 1,
  steps: [
    { id: "s1", owner: BOB, intent: "investigate", description: "…", needs: [], status: "pending", updatedAt: 1 },
    { id: "s2", owner: ALICE, intent: "review", description: "…", needs: ["s1"], status: "pending", updatedAt: 1 },
  ],
};
const messageFrom = (from: string, extra: Partial<RoomMessage> = {}): RoomMessage => ({
  id: Math.random().toString(36),
  threadId: deriveThreadId(from, ALICE, "sandbox"),
  from,
  fromName: from.slice(0, 1),
  to: ALICE,
  project: "sandbox",
  intent: "say",
  findings: "…",
  ts: 2,
  ...extra,
});

describe("participants", () => {
  it("creator, owners, and whoever weighed in — nobody else", () => {
    expect(isParticipant(ticket, [], ALICE)).toBe(true);
    expect(isParticipant(ticket, [], BOB)).toBe(true);
    expect(isParticipant(ticket, [], CAROL)).toBe(false);
    expect(isParticipant(ticket, [messageFrom(CAROL, { ticketId: "t1" })], CAROL)).toBe(true);
    expect(isParticipant(ticket, [messageFrom(CAROL)], CAROL)).toBe(false); // about the project, not the ticket
    expect(isParticipant(ticket, [messageFrom(CAROL, { ticketId: "t1" })], DAVE)).toBe(false);
  });
});

describe("myThreadFor — where the update lands", () => {
  it("someone who weighed in: the thread their own message went on", () => {
    const message = messageFrom(CAROL, { ticketId: "t1", threadId: "carol-alice-thread" });
    expect(myThreadFor(ticket, [message], CAROL, BOB)).toBe("carol-alice-thread");
  });
  it("an owner: their step's thread", () => {
    expect(myThreadFor(ticket, [], BOB, ALICE)).toBe(stepThreadId(ticket, ticket.steps[0]!));
  });
  it("the creator: the thread with whoever acted (their step), else the pair thread", () => {
    expect(myThreadFor(ticket, [], ALICE, BOB)).toBe(stepThreadId(ticket, ticket.steps[0]!));
    // alice owns s2 herself, so her own step wins before the actor's — for a creator with no step:
    const oneStepTicket: Ticket = { ...ticket, steps: [ticket.steps[0]!] };
    expect(myThreadFor(oneStepTicket, [], ALICE, BOB)).toBe(stepThreadId(oneStepTicket, oneStepTicket.steps[0]!));
    expect(myThreadFor(oneStepTicket, [], ALICE, CAROL)).toBe(deriveThreadId(ALICE, CAROL, "sandbox"));
  });
});

describe("stepChanges", () => {
  it("reports steps that reached settled or failed, once", () => {
    const before = new Map([["t1", ticket]]);
    const after = new Map([["t1", { ...ticket, steps: [{ ...ticket.steps[0]!, status: "settled" as const, result: "loop bound" }, ticket.steps[1]!] }]]);
    const changes = stepChanges(before, after);
    expect(changes.map((change) => [change.step.id, change.from, change.to])).toEqual([["s1", "pending", "settled"]]);
    expect(stepUpdateText(changes[0]!, "bob")).toBe('bob settled step s1 (investigate) on the ticket "fix NaN" (t1): loop bound');
    expect(stepChanges(after, after)).toEqual([]);
  });
  it("a ticket seen for the first time with settled steps counts (the view caught up)", () => {
    const settled = { ...ticket, steps: [{ ...ticket.steps[0]!, status: "failed" as const, result: "no repo" }, ticket.steps[1]!] };
    expect(stepChanges(new Map(), new Map([["t1", settled]])).map((change) => change.to)).toEqual(["failed"]);
  });
});

describe("an investigation answered", () => {
  const plan: Ticket = { ...ticket, id: "plan", kind: "plan", steps: [] };
  const question: Ticket = { ...ticket, id: "q", kind: "investigation", steps: [], from: ["plan"] };
  const closed: Ticket = { ...question, closed: { by: ALICE, ts: 2, outcome: "done" } };
  const room = (...tickets: Ticket[]) => new Map(tickets.map((one) => [one.id, one]));

  it("reaches the open ticket it grew from when it closes", () => {
    const answered = answeredInvestigations(room(plan, question), room(plan, closed));
    expect(answered.map(({ investigation, parents }) => [investigation.id, parents.map((parent) => parent.id)])).toEqual([["q", ["plan"]]]);
  });

  it("is not news again, nor news to a ticket already closed", () => {
    expect(answeredInvestigations(room(plan, closed), room(plan, closed))).toEqual([]);
    expect(answeredInvestigations(new Map(), room(plan, closed))).toEqual([]);
    const done: Ticket = { ...plan, closed: { by: ALICE, ts: 3 } };
    expect(answeredInvestigations(room(done, question), room(done, closed))).toEqual([]);
  });
});

describe("what a step is handed when it comes up", () => {
  const review: Ticket = {
    id: "r1",
    project: "sandbox",
    goal: "cache the diff",
    createdBy: ALICE,
    structureAt: 1,
    kind: "review",
    updatedAt: 1,
    steps: [
      { id: "bob", owner: BOB, intent: "review", description: "…", needs: [], status: "failed", result: "split the cache out\nand name it", updatedAt: 2 },
      { id: "carol", owner: CAROL, intent: "review", description: "…", needs: [], status: "settled", result: "fine by me", updatedAt: 2 },
      { id: "address", owner: ALICE, intent: "address", description: "…", needs: [], status: "pending", updatedAt: 1 },
    ],
  };
  const comment = (author: string, authorName: string, body: string, detail?: string): ReviewComment => ({
    id: `${authorName}-1`,
    ticketId: "r1",
    author,
    authorName,
    commit: "abc",
    file: "src/cache.ts",
    line: 12,
    side: "RIGHT",
    body,
    ...(detail ? { detail } : {}),
    ts: 3,
  });

  it("an author's address step: every take, a request for changes too, and the readers' comments, each to be answered", () => {
    const handed = stepInputs(review, review.steps[2]!, [comment(BOB, "bob", "must: no global", "a global cache leaks across rooms"), comment(ALICE, "alice", "my own note")]);
    expect(handed).toBe(
      [
        "What the readers said:",
        "- bob (review, asked for changes): split the cache out\nand name it",
        "- carol (review): fine by me",
        "Their comments on the code:",
        "- src/cache.ts:12, bob: must: a global cache leaks across rooms",
        "Every point in these gets an answer: agreed and fixed (say what changed), disagreed (say why), or not done as asked (say why). The answers go in the settle-step result, point by point, none left out.",
      ].join("\n"),
    );
  });

  it("any other step: only what the steps it waited on settled", () => {
    expect(stepInputs(ticket, ticket.steps[1]!, [])).toBe("");
    const settled: Ticket = { ...ticket, steps: [{ ...ticket.steps[0]!, status: "settled", result: "found it" }, ticket.steps[1]!] };
    expect(stepInputs(settled, settled.steps[1]!, [])).toBe("Settled inputs from earlier steps:\n- s1 (investigate): found it");
  });
});
