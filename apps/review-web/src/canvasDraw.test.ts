import { describe, expect, test } from "vitest";
import type { Proposal, Screen } from "./canvasData";
import { draftProposal, draftScreen, findScreen } from "./canvasDraw";

const by = { name: "Benjamin", agent: "Browser agent" };
const now = new Date("2026-12-10T12:00:00Z");
const design = { type: "frame", children: [{ type: "heading", text: "Hi" }] };

const drawn = (proposals: Proposal[], screens: Screen[], input: Parameters<typeof draftProposal>[0]) => {
  const result = draftProposal(input, proposals, by, now);
  if (typeof result === "string") throw new Error(result);
  return { proposals: [...proposals, result.proposal], screens: [...screens, ...result.screens] };
};

describe("drawing on a canvas", () => {
  test("a fresh proposal takes the next letter, one built on others is named from them", () => {
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", design }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Two", screens: [{ name: "Home", design }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Both", basedOn: ["b", "A"], screens: [{ name: "Home", design }] });
    expect(canvas.proposals.map((proposal) => proposal.label)).toEqual(["A", "B", "BA1"]);
  });

  test("building on a proposal that is not there is refused, naming the ones that are", () => {
    const canvas = drawn([], [], { title: "One", screens: [{ name: "Home", design }] });
    expect(draftProposal({ title: "Next", basedOn: ["Q"], screens: [{ name: "Home", design }] }, canvas.proposals, by, now)).toBe('no proposal "Q" — there are A');
  });

  test("a screen added at a place in the flow moves the later ones along; a redraw keeps its place", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Home", design }, { name: "Watch", design }] });
    const added = draftScreen({ proposal: "a", name: "Search", position: 1, design }, canvas.proposals, canvas.screens, by, now);
    if (typeof added === "string") throw new Error(added);
    expect(added.screen.order).toBe(1);
    expect(added.moved.map((screen) => [screen.name, screen.order])).toEqual([["Watch", 2]]);

    const redrawn = draftScreen({ proposal: "A", name: "watch", design }, canvas.proposals, canvas.screens, by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect([redrawn.redrawn, redrawn.screen.name, redrawn.screen.order, redrawn.moved.length]).toEqual([true, "Watch", 1, 0]);
  });

  test("a screen is found as label/name, whatever the case", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Watch · Comments", design }] });
    const found = findScreen("a/watch · comments", canvas.proposals, canvas.screens);
    expect(typeof found === "string" ? found : found.screen.name).toBe("Watch · Comments");
  });
});
