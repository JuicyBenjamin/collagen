import { describe, expect, it } from "vitest";
import { logDecision, type LoggedDecision, type ReviewContext, type Ticket } from "@collagen/p2p";
import { decisionDesignsOf } from "./decisionDesigns";
import { ticketView } from "./ticketView";

const ALICE = "a".repeat(64);
const BOB = "b".repeat(64);

const ticket = (id: string, by: string, extra: Partial<Ticket> = {}): Ticket => ({
  id,
  project: "shop",
  title: id,
  goal: id,
  createdBy: by,
  kind: "task",
  structureAt: 1,
  updatedAt: 1,
  steps: [{ id: "s1", owner: by, intent: "build", description: "build it", needs: [], status: "suspended", updatedAt: 1 }],
  ...extra,
});

// bob's look ticket waits on another: it is his alone until that one closes
const first = ticket("first-1", BOB);
const look = ticket("look-123", BOB, { title: "Secret look", after: ["first-1"] });
const decision: LoggedDecision = {
  id: "e1",
  by: BOB,
  at: 2,
  title: "Calm header",
  what: "The header stays plain",
  userReason: "as the look says",
  design: { canvas: "look-123", ticket: "look-123", row: "A1", rowId: "row-1", frame: "Home", frameId: "frame-1", handle: "A1/Home", how: "named" },
  departs: "the secret look has a banner",
};
const task = logDecision(ticket("task-1", BOB), [decision]) as Ticket;
const review = ticket("review-1", BOB, { kind: "review", from: ["task-1"] });
const all = new Map([first, look, task, review].map((each) => [each.id, each]));
const context = { ticketId: "review-1", decisions: [{ id: "d1", title: "Calm header", what: "The header stays plain", where: [], logged: "e1" }], forks: [] } as unknown as ReviewContext;

// a design the reader may not see is answered before any canvas is read
const unread = new Proxy({}, { get: () => () => { throw new Error("a canvas was read"); } }) as Parameters<typeof decisionDesignsOf>[0];

describe("a decision's design is seen only by who may see its canvas's ticket", () => {
  it("says nothing of a canvas on a ticket the reader cannot see, to the page or to an agent", () => {
    // alice, who cannot see bob's waiting ticket: neither its handle, its title nor how the decision departs from it
    expect(decisionDesignsOf(unread, "room", review, all, context, ALICE)).toEqual(new Map([["d1", { hidden: true }]]));
    const read = ticketView(task, () => "bob", undefined, [], all, ALICE) as { decisions: ReadonlyArray<{ design: string; departs: string }> };
    expect(read.decisions[0]).toMatchObject({ design: "on a ticket you cannot see", departs: "" });

    // bob, its author, reads where it is and how it departs
    const his = ticketView(task, () => "bob", undefined, [], all, BOB) as { decisions: ReadonlyArray<{ design: string; departs: string }> };
    expect(his.decisions[0]).toMatchObject({ design: 'look-123 A1/Home (frame Home of row A1, on task "Secret look")', departs: "the secret look has a banner" });
  });
});
