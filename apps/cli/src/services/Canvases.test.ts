import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Effect } from "effect";
import type { CanvasFrame } from "@collagen/p2p";
import type { Proposal } from "@collagen/review-web/canvasData";
import { makeCanvases, type CanvasNet } from "./Canvases";

// Two members' collagens, each with its own copy of the room's canvases,
// linked the way the room links them: a frame from one to the other, or to
// everyone present. Delivered in order, as the swarm delivers them.

const ROOM = "room-1";

const proposal = (id: string, title: string, at: string): Proposal => ({
  id,
  label: title.slice(0, 1),
  round: 1,
  title,
  basedOn: [],
  by: { name: "Benjamin", agent: "Claude Code" },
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
          alice.propose(canvas.id, proposal("d1", "Classic", "2026-12-10T10:00:00Z"));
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
          alice.propose(canvas.id, proposal("d1", "Classic", "2026-12-10T10:00:00Z"));
          bob.propose(canvas.id, proposal("d2", "Passwordless", "2026-12-10T10:01:00Z"));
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
          bob.propose(canvas.id, proposal("d2", "Passwordless", "2026-12-10T10:01:00Z"));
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
          bob.propose(elsewhere.id, proposal("d9", "Secret", "2026-12-10T10:02:00Z"));
          meet();
          expect(alice.get(elsewhere.id)).toBeUndefined();
          bob.heard(ROOM, "alice", { canvas: elsewhere.id, name: "Not yours", createdAt: elsewhere.createdAt, message: "AAA=" });
          expect(titles(bob.proposals(elsewhere.id))).toEqual(["Secret"]);
          expect(bob.get(canvas.id)?.roomId).toBe(ROOM);
        }),
      ),
    ));
});
