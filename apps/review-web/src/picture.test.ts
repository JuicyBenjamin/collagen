import { describe, expect, it } from "vitest";
import type { Decision, DesignSpot, Fork, Link } from "./data";
import { layoutOf, pictureOf } from "./picture";

const spot = (handle: string, path: string): DesignSpot => ({ handle, path, moment: "logged", drawn: { at: "gone", what: "row" } });
const cart = spot("A1/Cart", "/c/1?row=A1&frame=Cart");
const pay = spot("part pay-button", "/c/1");

describe("the picture of what a review built", () => {
  it("is a box per decision with code here, in columns right of what each uses, lines into one box joined, none implied or webbing, boxes with none apart, and the files no box holds by folder", () => {
    const links: ReadonlyArray<Link> = [
      { from: "cart.ts", to: "pay.ts", names: ["pay"] },
      { from: "cart.ts", to: "cartRow.ts", names: ["Row"] },
      { from: "pay.ts", to: "money.ts", names: ["round"] },
      { from: "log.ts", to: "money.ts", names: [] },
      { from: "cart.ts", to: "money.ts", names: ["cents"] },
      // the two use each other: the way back is not drawn
      { from: "money.ts", to: "log.ts", names: ["log"] },
      // two boxes only the cart uses: their lines skip two columns, joined
      { from: "cart.ts", to: "tax.ts", names: ["tax"] },
      { from: "cart.ts", to: "ship.ts", names: ["ship"] },
      // a rename every file takes: it touches all the others
      ...["cart.ts", "pay.ts", "money.ts", "log.ts", "tax.ts", "ship.ts"].map((from) => ({ from, to: "names.ts", names: ["label"] })),
    ];
    const decisions: ReadonlyArray<Decision> = [
      { id: "d1", title: "Pay from the cart", what: "One step", where: ["cart.ts:9", "cart.ts:2-4", "cartRow.ts:1"], design: cart, logged: "e1" },
      { id: "d2", title: "Pay says the total", what: "The sum", where: ["pay.ts:3", "pay.test.ts:1"], design: pay },
      // on a ticket the reader may not see: no spot
      { id: "d3", title: "Round to the cent", what: "Cents", where: ["money.ts:7-9"], design: { hidden: true } },
      { id: "d4", title: "Logs say less", what: "Less", where: ["log.ts"] },
      // no code in the diff: no box
      { id: "d5", title: "Docs", what: "Words", where: ["README.md:1"] },
      { id: "d6", title: "Names say what", what: "Renamed", where: ["names.ts"] },
      { id: "d7", title: "Tax shown", what: "Tax", where: ["tax.ts"] },
      { id: "d8", title: "Shipping shown", what: "Shipping", where: ["ship.ts"] },
    ];
    const forks: ReadonlyArray<Fork> = [{ id: "f1", at: "pay.ts:5", title: "How to pay", chose: "A button", instead: "a link", reason: "" }];
    const files = new Set(["cart.ts", "cartRow.ts", "pay.ts", "money.ts", "log.ts", "names.ts", "tax.ts", "ship.ts", "util/a.ts", "util/b.ts", "index.ts"]);

    const picture = pictureOf(links, decisions, forks, files);

    expect(picture.boxes).toEqual([
      { id: "d1", kind: "decision", title: "Pay from the cart", what: "One step", spot: cart, code: [{ file: "cart.ts", lines: [{ from: 2, to: 4 }, { from: 9, to: 9 }] }, { file: "cartRow.ts", lines: [{ from: 1, to: 1 }] }] },
      { id: "d2", kind: "decision", title: "Pay says the total", what: "The sum", spot: pay, code: [{ file: "pay.ts", lines: [{ from: 3, to: 3 }] }] },
      { id: "d3", kind: "decision", title: "Round to the cent", what: "Cents", code: [{ file: "money.ts", lines: [{ from: 7, to: 9 }] }] },
      { id: "d4", kind: "decision", title: "Logs say less", what: "Less", code: [{ file: "log.ts", lines: [] }] },
      { id: "d6", kind: "decision", title: "Names say what", what: "Renamed", code: [{ file: "names.ts", lines: [] }] },
      { id: "d7", kind: "decision", title: "Tax shown", what: "Tax", code: [{ file: "tax.ts", lines: [] }] },
      { id: "d8", kind: "decision", title: "Shipping shown", what: "Shipping", code: [{ file: "ship.ts", lines: [] }] },
      { id: "f1", kind: "fork", title: "How to pay", what: "A button", code: [{ file: "pay.ts", lines: [{ from: 5, to: 5 }] }] },
    ]);
    expect(picture.lines.map((line) => `${line.from}>${line.to}`)).toEqual(["d1>d2", "d1>f1", "d2>d3", "f1>d3", "d4>d3", "d1>d3", "d3>d4", "d1>d7", "d1>d8", "d1>d6", "d2>d6", "f1>d6", "d3>d6", "d4>d6", "d7>d6", "d8>d6"]);
    expect(picture.loose).toEqual([
      { folder: "util", files: ["util/a.ts", "util/b.ts"] },
      { folder: "", files: ["index.ts"] },
    ]);

    const layout = layoutOf(picture);

    // the rename touches every other box: a hub, drawn with no lines
    expect(layout.hubs).toEqual(new Map([["d6", ["d1", "d2", "f1", "d3", "d4", "d7", "d8"]]]));
    expect(layout.alone).toEqual(["d6"]);
    // d4 first: in the loop the way back counts nothing; d1 uses what is furthest right; the lines to d1 pass under the boxes in one slot a column
    expect(layout.columns).toEqual([
      [{ kind: "box", id: "d4" }, { kind: "box", id: "d7" }, { kind: "box", id: "d8" }],
      [{ kind: "box", id: "d3" }, { kind: "pass", id: "pass:d1@1" }],
      [{ kind: "box", id: "d2" }, { kind: "box", id: "f1" }, { kind: "pass", id: "pass:d1@2" }],
      [{ kind: "box", id: "d1" }],
    ]);
    // d1 uses d3 through d2: that line is implied, not drawn. A lane is the slot lines go to: lines to one box share it
    expect(layout.routes.map((route) => ({ line: `${route.line.from}>${route.line.to}`, via: route.via, lanes: route.lanes }))).toEqual([
      { line: "d1>d2", via: ["d2", "d1"], lanes: [{ lane: 0, of: 1 }] },
      { line: "d1>f1", via: ["f1", "d1"], lanes: [{ lane: 0, of: 1 }] },
      { line: "d2>d3", via: ["d3", "d2"], lanes: [{ lane: 2, of: 3 }] },
      { line: "f1>d3", via: ["d3", "f1"], lanes: [{ lane: 0, of: 3 }] },
      { line: "d3>d4", via: ["d4", "d3"], lanes: [{ lane: 1, of: 2 }] },
      { line: "d1>d7", via: ["d7", "pass:d1@1", "pass:d1@2", "d1"], lanes: [{ lane: 0, of: 2 }, { lane: 1, of: 3 }, { lane: 0, of: 1 }] },
      { line: "d1>d8", via: ["d8", "pass:d1@1", "pass:d1@2", "d1"], lanes: [{ lane: 0, of: 2 }, { lane: 1, of: 3 }, { lane: 0, of: 1 }] },
    ]);
  });
});
