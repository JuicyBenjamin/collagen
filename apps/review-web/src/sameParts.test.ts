import { describe, expect, it } from "vitest";
import { sameParts } from "./sameParts";

describe("data read again", () => {
  const read = () => ({
    units: [
      { id: "u1", hunks: [{ id: "h1", lines: ["a", "b"] }] },
      { id: "u2", hunks: [{ id: "h2", lines: ["c"] }] },
    ],
    commit: "abc",
  });

  it("is the very same data when nothing in it changed", () => {
    const last = read();
    expect(sameParts(last, read())).toBe(last);
  });

  it("keeps the parts that did not change and takes the ones that did", () => {
    const last = read();
    const next = read();
    next.units[1]!.hunks[0]!.lines.push("d");
    const shared = sameParts(last, next);
    expect(shared).not.toBe(last);
    expect(shared.units[0]).toBe(last.units[0]);
    expect(shared.units[1]).not.toBe(last.units[1]);
    expect(shared.units[1]!.hunks[0]!.lines).toEqual(["c", "d"]);
  });

  it("sees a part added, taken away, or a field gone", () => {
    const last = read();
    expect(sameParts(last, { ...read(), units: read().units.slice(0, 1) }).units).toHaveLength(1);
    const grown = sameParts(last, { ...read(), units: [...read().units, { id: "u3", hunks: [] }] });
    expect(grown.units).toHaveLength(3);
    expect(grown.units[0]).toBe(last.units[0]);
    const { commit: _, ...without } = read();
    expect(sameParts(last, without)).toEqual(without);
  });

  it("never takes a Map or a Date for unchanged without looking", () => {
    const last = { at: new Date(0), seen: new Map([["a", 1]]) };
    const next = { at: new Date(1), seen: new Map([["a", 2]]) };
    const shared = sameParts(last, next);
    expect(shared.at).toBe(next.at);
    expect(shared.seen).toBe(next.seen);
  });
});
