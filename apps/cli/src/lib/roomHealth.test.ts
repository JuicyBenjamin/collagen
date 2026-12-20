import { describe, expect, it } from "vitest";
import { troubleOf, waitersOf, type RoomState } from "./roomHealth";

const healthy: RoomState = {
  now: 100_000,
  net: "devnet",
  protocol: "13",
  firewalled: false,
  logOpen: true,
  invited: false,
  writable: true,
  awaiting: false,
  refusal: null,
  here: [{ name: "bob", protocol: "13" }],
  away: ["mille"],
  strangers: [],
  otherProtocol: [],
  waiting: [],
  waiters: [],
  mayLetIn: true,
  declined: [],
  admitFailed: [],
  open: 1,
  connecting: 0,
  peers: { found: 1, open: 1, connecting: 0, failed: 0, why: null },
};

describe("what keeps a room from working", () => {
  it("is nothing for a room whose members are here and whose log is written", () => {
    expect(troubleOf(healthy)).toBe(null);
  });

  it("is waiting to be let in, with who could do it", () => {
    expect(troubleOf({ ...healthy, awaiting: true, logOpen: false, writable: false })).toEqual({
      what: "Waiting for a member to let this device in — 1 member connected.",
      next: "Ask someone who may let people in to open collagen.",
      brief: "waiting to be let in",
    });
    expect(troubleOf({ ...healthy, awaiting: true, here: [], firewalled: true })?.next).toBe(
      "Nobody from the room is online: ask a member to open collagen. This machine is not reachable directly, so a member on an open network has to be online.",
    );
  });

  it("names the peer on another protocol before anything that follows from it", () => {
    expect(troubleOf({ ...healthy, writable: false, here: [{ name: "carol", protocol: "12" }] })?.what).toBe("carol runs collagen protocol 12, this device 13: nothing gets through.");
  });

  it("says an admit failed, and how long ago", () => {
    expect(troubleOf({ ...healthy, admitFailed: [{ name: "nina", why: "writer add timed out", at: 40_000 }] })?.what).toBe("Letting nina into the room's log failed 60 s ago: writer add timed out");
  });

  it("is the room's own members out of reach, whatever another room has connected", () => {
    const cutOff = { ...healthy, here: [], open: 3 };
    expect(troubleOf({ ...cutOff, peers: { found: 0, open: 0, connecting: 0, failed: 0, why: null } })?.what).toBe("No member of the room is connected (mille away).");
    expect(troubleOf({ ...cutOff, peers: { found: 2, open: 0, connecting: 0, failed: 4, why: "HOLEPUNCH_ABORTED" } })?.what).toBe(
      "2 devices of this room found online, none reached after 4 attempts: punching through the two networks failed (HOLEPUNCH_ABORTED).",
    );
  });
});

describe("who wants into a room", () => {
  it("is those whose invite waits on a yes, first asked first, then those at the door: nobody twice, nobody turned away", () => {
    const asked = new Map([
      ["key-nina", { name: "nina", at: 2_000 }],
      ["key-omar", { name: "omar", at: 1_000 }],
    ]);
    const atDoor = [
      { key: "key-nina", name: "nina" },
      { key: "key-pia", name: "pia" },
      { key: "key-turned", name: "quinn" },
      { key: "0123456789abcdef", name: "" },
    ];
    expect(waitersOf(asked, atDoor, (key) => key === "key-turned")).toEqual([
      { key: "key-omar", name: "omar", at: 1_000 },
      { key: "key-nina", name: "nina", at: 2_000 },
      { key: "key-pia", name: "pia", at: null },
      { key: "0123456789abcdef", name: "01234567", at: null },
    ]);
  });
});
