import { describe, expect, it } from "vitest";
import type { Decision, DesignSpot, Fork, Link } from "./data";
import { layoutOf, pictureOf } from "./picture";

const spot = (handle: string, path: string): DesignSpot => ({ handle, path, moment: "logged", drawn: { at: "gone", what: "row" } });
const cart = spot("A1/Cart", "/c/1?row=A1&frame=Cart");
const pay = spot("part pay-button", "/c/1");

describe("the picture of what a review built", () => {
  it("is a box per decision with code here, in columns right of what each uses, lines in lanes of their own, and the files no box holds by folder", () => {
    const links: ReadonlyArray<Link> = [
      { from: "cart.ts", to: "pay.ts", names: ["pay"] },
      { from: "cart.ts", to: "cartRow.ts", names: ["Row"] },
      { from: "pay.ts", to: "money.ts", names: ["round"] },
      { from: "log.ts", to: "money.ts", names: [] },
      { from: "cart.ts", to: "money.ts", names: ["cents"] },
      // the two use each other: the way back is not drawn
      { from: "money.ts", to: "log.ts", names: ["log"] },
    ];
    const decisions: ReadonlyArray<Decision> = [
      { id: "d1", title: "Pay from the cart", what: "One step", where: ["cart.ts:9", "cart.ts:2-4", "cartRow.ts:1"], design: cart, logged: "e1" },
      { id: "d2", title: "Pay says the total", what: "The sum", where: ["pay.ts:3", "pay.test.ts:1"], design: pay },
      // on a ticket the reader may not see: no spot
      { id: "d3", title: "Round to the cent", what: "Cents", where: ["money.ts:7-9"], design: { hidden: true } },
      { id: "d4", title: "Logs say less", what: "Less", where: ["log.ts"] },
      // no code in the diff: no box
      { id: "d5", title: "Docs", what: "Words", where: ["README.md:1"] },
    ];
    const forks: ReadonlyArray<Fork> = [{ id: "f1", at: "pay.ts:5", title: "How to pay", chose: "A button", instead: "a link", reason: "" }];
    const files = new Set(["cart.ts", "cartRow.ts", "pay.ts", "money.ts", "log.ts", "util/a.ts", "util/b.ts", "index.ts"]);

    const picture = pictureOf(links, decisions, forks, files);

    expect(picture.boxes).toEqual([
      { id: "d1", kind: "decision", title: "Pay from the cart", what: "One step", spot: cart, code: [{ file: "cart.ts", lines: [{ from: 2, to: 4 }, { from: 9, to: 9 }] }, { file: "cartRow.ts", lines: [{ from: 1, to: 1 }] }] },
      { id: "d2", kind: "decision", title: "Pay says the total", what: "The sum", spot: pay, code: [{ file: "pay.ts", lines: [{ from: 3, to: 3 }] }] },
      { id: "d3", kind: "decision", title: "Round to the cent", what: "Cents", code: [{ file: "money.ts", lines: [{ from: 7, to: 9 }] }] },
      { id: "d4", kind: "decision", title: "Logs say less", what: "Less", code: [{ file: "log.ts", lines: [] }] },
      { id: "f1", kind: "road", title: "How to pay", what: "A button", code: [{ file: "pay.ts", lines: [{ from: 5, to: 5 }] }] },
    ]);
    expect(picture.lines.map((line) => `${line.from}>${line.to}`)).toEqual(["d1>d2", "d1>f1", "d2>d3", "f1>d3", "d4>d3", "d1>d3", "d3>d4"]);
    expect(picture.loose).toEqual([
      { folder: "util", files: ["util/a.ts", "util/b.ts"] },
      { folder: "", files: ["index.ts"] },
    ]);

    const layout = layoutOf(picture);

    // d4 first: in the loop the way back counts nothing; d1 uses what is furthest right
    expect(layout.columns).toEqual([
      [{ kind: "box", id: "d4" }],
      [{ kind: "box", id: "d3" }],
      [
        { kind: "box", id: "d2" },
        { kind: "box", id: "f1" },
        { kind: "pass", id: "pass:d3>d1@2" },
      ],
      [{ kind: "box", id: "d1" }],
    ]);
    expect(layout.routes.map((route) => ({ line: `${route.line.from}>${route.line.to}`, via: route.via, lanes: route.lanes }))).toEqual([
      { line: "d1>d2", via: ["d2", "d1"], lanes: [{ lane: 0, of: 3 }] },
      { line: "d1>f1", via: ["f1", "d1"], lanes: [{ lane: 1, of: 3 }] },
      // two boxes leaving d3 share its one lane: one box, so no bar is shared
      { line: "d2>d3", via: ["d3", "d2"], lanes: [{ lane: 0, of: 1 }] },
      { line: "f1>d3", via: ["d3", "f1"], lanes: [{ lane: 0, of: 1 }] },
      { line: "d1>d3", via: ["d3", "pass:d3>d1@2", "d1"], lanes: [{ lane: 0, of: 1 }, { lane: 2, of: 3 }] },
      { line: "d3>d4", via: ["d4", "d3"], lanes: [{ lane: 0, of: 1 }] },
    ]);
  });
});
