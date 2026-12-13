import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Effect } from "effect";
import type { CanvasFrame } from "@collagen/p2p";
import type { DesignPart, Proposal, Screen } from "@collagen/review-web/canvasData";
import { makeCanvases, type CanvasNet } from "./Canvases";

// Two members' collagens, each with its own copy of the room's canvases,
// linked the way the room links them: a frame from one to the other, or to
// everyone present. Delivered in order, as the swarm delivers them.

const ROOM = "room-1";

const proposal = (id: string, title: string, at: string, who: "Alice" | "Bob"): Proposal => ({
  id,
  label: `${who.slice(0, 1)}1`,
  title,
  basedOn: [],
  by: { name: who, agent: "Claude Code", key: who.toLowerCase() },
  at,
});

function link() {
  const queue: Array<() => void> = [];
  let connected = false;
  // both are members of ROOM only: frames of any other room never cross
  const sides: Partial<Record<"alice" | "bob", { heard: (roomId: string, person: string, frame: Omit<CanvasFrame, "kind">) => void }>> = {};
  const netOf = (me: "alice" | "bob"): CanvasNet => ({
    send: (roomId, person, frame) => {
      const other = me === "alice" ? "bob" : "alice";
      if (!connected || roomId !== ROOM || (person !== null && person !== other)) return;
      queue.push(() => sides[other]?.heard(roomId, me, frame));
    },
  });
  return {
    netOf,
    sides,
    setConnected: (value: boolean) => {
      connected = value;
    },
    flush: () => {
      for (let turns = 0; queue.length > 0 && turns < 1000; turns++) queue.shift()!();
    },
  };
}

const twoMembers = Effect.gen(function* () {
  const wire = link();
  const alice = yield* makeCanvases(mkdtempSync(join(tmpdir(), "canvases-alice-")), wire.netOf("alice"));
  const bob = yield* makeCanvases(mkdtempSync(join(tmpdir(), "canvases-bob-")), wire.netOf("bob"));
  wire.sides.alice = alice;
  wire.sides.bob = bob;
  const meet = () => {
    wire.setConnected(true);
    alice.met(ROOM, "bob");
    bob.met(ROOM, "alice");
    wire.flush();
  };
  return { alice, bob, wire, meet };
});

const titles = (proposals: ReadonlyArray<Proposal>) => proposals.map((each) => each.title);

describe("canvases between members", () => {
  it("a canvas made before two members meet reaches the other, proposals and all", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob, meet } = yield* twoMembers;
          const canvas = alice.create(ROOM, "Login ideas");
          alice.propose(canvas.id, proposal("d1", "Classic", "2026-12-10T10:00:00Z", "Alice"));
          meet();
          expect(bob.get(canvas.id)).toMatchObject({ roomId: ROOM, name: "Login ideas" });
          expect(titles(bob.proposals(canvas.id))).toEqual(["Classic"]);
        }),
      ),
    ));

  it("what each proposed while apart is on both once they meet", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob, wire, meet } = yield* twoMembers;
          const canvas = alice.create(ROOM, "Login ideas");
          meet();
          wire.setConnected(false);
          alice.propose(canvas.id, proposal("d1", "Classic", "2026-12-10T10:00:00Z", "Alice"));
          bob.propose(canvas.id, proposal("d2", "Passwordless", "2026-12-10T10:01:00Z", "Bob"));
          expect(titles(bob.proposals(canvas.id))).toEqual(["Passwordless"]);
          meet();
          expect(titles(alice.proposals(canvas.id))).toEqual(["Classic", "Passwordless"]);
          expect(titles(bob.proposals(canvas.id))).toEqual(["Classic", "Passwordless"]);
        }),
      ),
    ));

  it("while they are together, a proposal made on one shows on the other at once", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob, wire, meet } = yield* twoMembers;
          const canvas = alice.create(ROOM, "Login ideas");
          meet();
          bob.propose(canvas.id, proposal("d2", "Passwordless", "2026-12-10T10:01:00Z", "Bob"));
          wire.flush();
          expect(titles(alice.proposals(canvas.id))).toEqual(["Passwordless"]);
        }),
      ),
    ));

  it("a member's messages for a canvas of another room are not written into it", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob, meet } = yield* twoMembers;
          const canvas = alice.create(ROOM, "Login ideas");
          const elsewhere = bob.create("room-2", "Not yours");
          bob.propose(elsewhere.id, proposal("d9", "Secret", "2026-12-10T10:02:00Z", "Bob"));
          meet();
          expect(alice.get(elsewhere.id)).toBeUndefined();
          bob.heard(ROOM, "alice", { canvas: elsewhere.id, name: "Not yours", createdAt: elsewhere.createdAt, message: "AAA=" });
          expect(titles(bob.proposals(elsewhere.id))).toEqual(["Secret"]);
          expect(bob.get(canvas.id)?.roomId).toBe(ROOM);
        }),
      ),
    ));
});

const TICKET = "e079aa7d-ff86-4125-82c3-5b2f7e939678";

const card = (id: string, html: string, at: string): DesignPart => ({ id, name: "card", html, by: { name: "Benjamin" }, at, since: at });

const screen = (id: string, proposalId: string, at: string): Screen => ({
  id,
  proposal: proposalId,
  order: 0,
  name: "Home",
  device: "desktop",
  theme: "dark",
  html: '<part name="card"></part>',
  by: { name: "Benjamin" },
  at,
});

const labels = (proposals: ReadonlyArray<Proposal>) => proposals.map((each) => `${each.label} ${each.title}${each.basedOn.length > 0 ? ` on ${each.basedOn.join("+")}` : ""}`);

describe("a ticket's canvas", () => {
  it("two people who open it apart meet on one canvas: labels apart, both cards kept, each screen with its own card", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob, meet } = yield* twoMembers;
          alice.forTicket(ROOM, TICKET, "Pull requests");
          alice.putPart(TICKET, card("card-alice", "<b>alice</b>", "2026-12-10T10:00:00Z"));
          alice.propose(TICKET, proposal("d1", "Decks", "2026-12-10T10:00:00Z", "Alice"));
          alice.putScreen(TICKET, screen("s1", "d1", "2026-12-10T10:00:00Z"));
          bob.forTicket(ROOM, TICKET, "Pull requests");
          bob.putPart(TICKET, card("card-bob", "<b>bob</b>", "2026-12-10T10:00:30Z"));
          bob.propose(TICKET, proposal("d2", "Rows", "2026-12-10T10:00:30Z", "Bob"));
          bob.putScreen(TICKET, screen("s2", "d2", "2026-12-10T10:00:30Z"));
          bob.propose(TICKET, { ...proposal("d3", "Rows, calmer", "2026-12-10T10:01:00Z", "Bob"), basedOn: ["d2"] });
          meet();
          for (const side of [alice, bob]) {
            expect(side.list(ROOM).map((canvas) => canvas.id)).toEqual([TICKET]);
            expect(labels(side.proposals(TICKET))).toEqual(["A1 Decks", "B1 Rows", "B2 Rows, calmer on B1"]);
            expect(side.parts(TICKET).map((part) => `${part.name} ${part.html}`).sort()).toEqual(["card <b>alice</b>", "card-2 <b>bob</b>"]);
            const html = new Map(side.screens(TICKET).map((each) => [each.id, each.html]));
            expect(html.get("s1")).toBe('<part name="card"></part>');
            expect(html.get("s2")).toBe('<part name="card-2"></part>');
          }
        }),
      ),
    ));

  it("a canvas linked to a ticket goes into the ticket's canvas, everything on it kept", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const { alice, bob, meet } = yield* twoMembers;
          const loose = alice.create(ROOM, "Pull requests");
          alice.propose(loose.id, proposal("d1", "Decks", "2026-12-10T10:00:00Z", "Alice"));
          bob.forTicket(ROOM, TICKET, "Pull requests");
          bob.propose(TICKET, proposal("d2", "Rows", "2026-12-10T10:00:30Z", "Bob"));
          expect(alice.linkTicket(loose.id, TICKET).id).toBe(TICKET);
          // drawn on the old one after: it follows
          alice.propose(loose.id, { ...proposal("d3", "Decks, calmer", "2026-12-10T10:01:00Z", "Alice"), basedOn: ["d1"] });
          meet();
          for (const side of [alice, bob]) {
            expect(side.list(ROOM).map((canvas) => canvas.id)).toEqual([TICKET]);
            expect(side.find(ROOM, loose.id.slice(0, 8))?.id).toBe(TICKET);
            expect(labels(side.proposals(TICKET))).toEqual(["A1 Decks", "B1 Rows", "A2 Decks, calmer on A1"]);
          }
        }),
      ),
    ));

  it("canvases kept before rooms had folders are found in their room's folder", () =>
    Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* () {
          const dir = mkdtempSync(join(tmpdir(), "canvases-loose-"));
          writeFileSync(join(dir, "4aa7e66a-0000-4000-8000-000000000000.json"), JSON.stringify({ id: "4aa7e66a-0000-4000-8000-000000000000", roomId: "64762097", name: "Pull requests", createdAt: "2026-12-10T10:00:00Z" }));
          mkdirSync(join(dir, "64762097"), { recursive: true });
          const canvases = yield* makeCanvases(dir);
          expect(canvases.list("64762097").map((canvas) => canvas.name)).toEqual(["Pull requests"]);
          expect(existsSync(join(dir, "64762097", "4aa7e66a-0000-4000-8000-000000000000.json"))).toBe(true);
        }),
      ),
    ));
});
