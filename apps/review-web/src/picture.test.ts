import { describe, expect, it } from "vitest";
import type { Decision, DesignSpot, Fork, Link } from "./data";
import { pictureOf } from "./picture";

const spot = (handle: string, path: string): DesignSpot => ({ handle, path, moment: "logged", drawn: { at: "gone", what: "row" } });
const cart = spot("A1/Cart", "/c/1?row=A1&frame=Cart");
const pay = spot("part pay-button", "/c/1");

describe("the picture of what a review built", () => {
  it("draws each spot with the code its decisions changed, a logged decision with no spot as itself, every other linked file alone, and a line where code in one uses code in another", () => {
    const links: ReadonlyArray<Link> = [
      { from: "cart.ts", to: "pay.ts", names: ["pay"] },
      { from: "pay.ts", to: "money.ts", names: ["round"] },
      { from: "cart.ts", to: "cartRow.ts", names: ["Row"] },
      { from: "log.ts", to: "money.ts", names: [] },
    ];
    const decisions: ReadonlyArray<Decision> = [
      { id: "d1", title: "Pay from the cart", what: "", where: ["cart.ts:2-4", "cartRow.ts:1"], design: cart, logged: "e1" },
      { id: "d2", title: "Pay says the total", what: "", where: ["pay.ts:3", "pay.test.ts:1"], design: pay, logged: "e2" },
      // on a ticket the reader may not see: no spot, so the decision stands alone
      { id: "d3", title: "Round to the cent", what: "", where: ["money.ts:7-9"], design: { hidden: true }, logged: "e3" },
      // told at review, not logged: its file stays a file
      { id: "d4", title: "Logs say less", what: "", where: ["log.ts:1"] },
      { id: "d5", title: "Totals stay", what: "", where: ["cart.ts:9"], design: cart, logged: "e5" },
    ];
    const forks: ReadonlyArray<Fork> = [{ id: "f1", at: "pay.ts:5", chose: "A button", instead: "a link", reason: "", design: pay, logged: "e6" }];
    const files = new Set(["cart.ts", "cartRow.ts", "pay.ts", "money.ts", "log.ts"]);

    const picture = pictureOf(links, decisions, forks, files);

    expect(picture.nodes).toEqual([
      {
        kind: "spot",
        id: "spot:/c/1?row=A1&frame=Cart#A1/Cart",
        spot: cart,
        decisions: [
          { id: "d1", title: "Pay from the cart" },
          { id: "d5", title: "Totals stay" },
        ],
        code: [
          { file: "cart.ts", lines: [{ from: 2, to: 4 }, { from: 9, to: 9 }] },
          { file: "cartRow.ts", lines: [{ from: 1, to: 1 }] },
        ],
      },
      {
        kind: "spot",
        id: "spot:/c/1#part pay-button",
        spot: pay,
        decisions: [
          { id: "d2", title: "Pay says the total" },
          { id: "f1", title: "A button" },
        ],
        code: [{ file: "pay.ts", lines: [{ from: 3, to: 3 }, { from: 5, to: 5 }] }],
      },
      { kind: "decision", id: "decision:d3", decision: { id: "d3", title: "Round to the cent" }, code: [{ file: "money.ts", lines: [{ from: 7, to: 9 }] }] },
      { kind: "file", id: "file:log.ts", file: "log.ts" },
    ]);
    expect(picture.lines).toEqual([
      { from: "spot:/c/1?row=A1&frame=Cart#A1/Cart", to: "spot:/c/1#part pay-button", links: [links[0]] },
      { from: "spot:/c/1#part pay-button", to: "decision:d3", links: [links[1]] },
      { from: "file:log.ts", to: "decision:d3", links: [links[3]] },
    ]);
  });

  it("is the files and their links alone when no decision was logged", () => {
    const links: ReadonlyArray<Link> = [{ from: "b.ts", to: "a.ts", names: ["a"] }];
    const decisions: ReadonlyArray<Decision> = [{ id: "d1", title: "Told", what: "", where: ["b.ts:1"] }];
    expect(pictureOf(links, decisions, [], new Set(["a.ts", "b.ts"]))).toEqual({
      nodes: [
        { kind: "file", id: "file:a.ts", file: "a.ts" },
        { kind: "file", id: "file:b.ts", file: "b.ts" },
      ],
      lines: [{ from: "file:b.ts", to: "file:a.ts", links }],
    });
  });
});
