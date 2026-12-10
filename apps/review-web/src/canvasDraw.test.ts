import { describe, expect, test } from "vitest";
import type { Proposal, Screen } from "./canvasData";
import { canvasLines, draftPart, draftProposal, draftScreen, findScreen, proposalDone, stickerLines, unheard, usesPart } from "./canvasDraw";

const by = { name: "Benjamin", agent: "Agent" };
const now = new Date("2026-12-10T12:00:00Z");
const html = "<h1>Hi</h1>";

const drawn = (proposals: Proposal[], screens: Screen[], input: Parameters<typeof draftProposal>[0]) => {
  const result = draftProposal(input, proposals, by, now);
  if (typeof result === "string") throw new Error(result);
  return { proposals: [...proposals, result.proposal], screens: [...screens, ...result.screens] };
};

describe("drawing on a canvas", () => {
  test("a fresh proposal takes the next letter, one built on others is named from them", () => {
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Two", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Both", basedOn: ["b", "A"], screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "All", basedOn: ["BA1", "B", "A"], screens: [{ name: "Home", html }] });
    expect(canvas.proposals.map((proposal) => proposal.label)).toEqual(["A", "B", "BA1", "BA2"]);
  });

  test("stickers read one line per place: who likes it and who does not, why, and what is said there", () => {
    const canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    const [proposal] = canvas.proposals;
    const [screen] = canvas.screens;
    const sticker = (kind: "like" | "dislike" | "comment", name: string, at: string, element?: string, note?: string) => ({
      id: `${name}-${at}`, kind, by: { name }, color: "#000", proposal: proposal!.id, x: 0, y: 0, at,
      ...(note ? { note } : {}),
      ...(element ? { screen: screen!.id, element: { path: "0.1", name: element } } : {}),
    });
    const stickers = [
      sticker("like", "Benjamin", "1"),
      sticker("dislike", "Benjamin", "2", "section.hero", "too loud"),
      sticker("like", "Kristian", "3", "section.hero"),
      sticker("comment", "Kristian", "4", "section.hero", "what if it were half as tall?"),
    ];
    expect(stickerLines(stickers, canvas.proposals, canvas.screens, [])).toEqual([
      "stickers (build on what is liked, leave out what is not, answer what is said; what one sits on is what it means):",
      "  A: the proposal: liked by Benjamin",
      '  A · Home: section.hero: liked by Kristian; not liked by Benjamin ("too loud"); Kristian says "what if it were half as tall?"',
    ]);
  });

  test("building on proposals your user has not stickered asks for what they said in the chat, only about those", () => {
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Two", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Both", basedOn: ["A", "B"], screens: [{ name: "Home", html }] });
    const [first, , both] = canvas.proposals;
    const liked = { id: "s", kind: "like" as const, by: { name: "Benjamin" }, color: "#000", proposal: first!.id, x: 0, y: 0, at: "1" };
    expect(unheard(both!, canvas.proposals, [], "Benjamin")).toContain("no stickers on A, B");
    expect(unheard(both!, canvas.proposals, [liked], "Benjamin")).toContain("no stickers on B:");
    expect(unheard(both!, canvas.proposals, [liked], "Kristian")).toContain("no stickers on A, B");
    expect(unheard(first!, canvas.proposals, [], "Benjamin")).toBe("");
  });

  test("a canvas reads the newest proposal's stickers, the older ones counted, all of them when asked", () => {
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Two", basedOn: ["A"], screens: [{ name: "Home", html }] });
    const [first, second] = canvas.proposals;
    const on = (proposalId: string, note: string, at: string) => ({ id: at, kind: "comment" as const, note, by: { name: "Benjamin" }, color: "#000", proposal: proposalId, x: 0, y: 0, at });
    const stickers = [on(first!.id, "old thought", "1"), on(second!.id, "new thought", "2")];
    const newest = canvasLines(canvas.proposals, canvas.screens, [], stickers).join("\n");
    expect(newest).toContain("new thought");
    expect(newest).not.toContain("old thought");
    expect(newest).toContain("1 older stickers");
    expect(canvasLines(canvas.proposals, canvas.screens, [], stickers, true).join("\n")).toContain("old thought");
  });

  test("building on a proposal that is not there is refused, naming the ones that are", () => {
    const canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    expect(draftProposal({ title: "Next", basedOn: ["Q"], screens: [{ name: "Home", html }] }, canvas.proposals, by, now)).toBe('no proposal "Q" — there are A');
  });

  test("a screen added at a place in the flow moves the later ones along; a redraw keeps its place", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Home", html }, { name: "Watch", html }] });
    const added = draftScreen({ proposal: "a", name: "Search", position: 1, html }, canvas.proposals, canvas.screens, by, now);
    if (typeof added === "string") throw new Error(added);
    expect(added.screen.order).toBe(1);
    expect(added.moved.map((screen) => [screen.name, screen.order])).toEqual([["Watch", 2]]);

    const redrawn = draftScreen({ proposal: "A", name: "watch", html }, canvas.proposals, canvas.screens, by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect([redrawn.redrawn, redrawn.screen.name, redrawn.screen.order, redrawn.moved.length]).toEqual([true, "Watch", 1, 0]);
  });

  test("a screen drawn in passes goes from outline to rough to detail", () => {
    const outlined = draftProposal({ title: "Focus", screens: [{ name: "Home" }, { name: "Watch" }] }, [], by, now);
    if (typeof outlined === "string") throw new Error(outlined);
    expect(outlined.screens.map((screen) => [screen.name, screen.stage, screen.html])).toEqual([["Home", "outline", ""], ["Watch", "outline", ""]]);
    expect(proposalDone(outlined.proposal, outlined.screens)).toBe('outlined proposal A "Focus": Home → Watch. Next: draw A/Home, A/Watch one at a time, rough: true for its shapes, then again without rough for the detail');

    const rough = draftScreen({ proposal: "A", name: "Home", html: "<main></main>", css: ".btn{background:grey}", rough: true }, [outlined.proposal], outlined.screens, by, now);
    if (typeof rough === "string") throw new Error(rough);
    expect([rough.screen.stage, rough.screen.order]).toEqual(["rough", 0]);

    const detailed = draftScreen({ proposal: "A", name: "Home", edits: [{ find: "<main></main>", replace: "<main>Saved for later</main>" }] }, [outlined.proposal], [rough.screen, outlined.screens[1]!], by, now);
    if (typeof detailed === "string") throw new Error(detailed);
    expect([detailed.screen.stage, detailed.screen.html]).toEqual([undefined, "<main>Saved for later</main>"]);

    // new html for the detail leaves the rough's css behind
    const redrawn = draftScreen({ proposal: "A", name: "Home", html: "<main><a class=btn>Save</a></main>" }, [outlined.proposal], [rough.screen, outlined.screens[1]!], by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect(redrawn.screen.css ?? "").toBe("");
  });

  test("a screen is found as label/name, whatever the case", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Watch · Comments", html }] });
    const found = findScreen("a/watch · comments", canvas.proposals, canvas.screens);
    expect(typeof found === "string" ? found : found.screen.name).toBe("Watch · Comments");
  });

  test("an edit changes the one place its text names; text found twice or not at all is refused", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Home", html: "<nav>Home</nav><button>Save</button><button>Save</button>", css: "nav { color: red }" }] });
    const edited = draftScreen({ proposal: "A", name: "Home", edits: [{ find: "<nav>Home</nav>", replace: "<nav>Start</nav>" }, { find: "red", replace: "blue", in: "css" }] }, canvas.proposals, canvas.screens, by, now);
    if (typeof edited === "string") throw new Error(edited);
    expect([edited.screen.html, edited.screen.css]).toEqual(["<nav>Start</nav><button>Save</button><button>Save</button>", "nav { color: blue }"]);

    expect(draftScreen({ proposal: "A", name: "Home", edits: [{ find: "<button>Save</button>", replace: "" }] }, canvas.proposals, canvas.screens, by, now)).toBe("edits[0]: its 'find' is 2 times in the html — make it text that occurs once");
    expect(draftScreen({ proposal: "A", name: "Home", edits: [{ find: "Share", replace: "" }] }, canvas.proposals, canvas.screens, by, now)).toBe("edits[0]: its 'find' is not in the html — make it text that occurs once");
  });

  test("a part is kept by its name whatever the case, and edited in place", () => {
    const written = draftPart({ name: "Top-Bar", html: "<header>WowTube</header>" }, [], by, now);
    if (typeof written === "string") throw new Error(written);
    const edited = draftPart({ name: "top-bar", edits: [{ find: "WowTube", replace: "WowTube Kids" }] }, [written.part], by, now);
    if (typeof edited === "string") throw new Error(edited);
    expect([edited.changed, edited.part.name, edited.part.html]).toEqual([true, "Top-Bar", "<header>WowTube Kids</header>"]);
  });

  test("a part put in through another part counts as used by the screen", () => {
    const parts = [
      { name: "masthead", html: '<header><part name="bell"></part></header>', by, at: now.toISOString() },
      { name: "bell", html: "<svg></svg>", by, at: now.toISOString() },
    ];
    expect([usesPart('<part name="masthead"></part>', "bell", parts), usesPart("<main></main>", "bell", parts)]).toEqual([true, false]);
  });

  test("a <part> that says name twice is refused: the second would be lost", () => {
    const { proposals } = drawn([], [], { title: "Library", screens: [{ name: "Home", html }] });
    const refused = draftScreen({ proposal: "A", name: "Watch", html: '<part name="comment" name="ingrid"></part>' }, proposals, [], by, now);
    expect(refused).toMatch(/says name twice/);
  });
});
