import { describe, expect, test } from "vitest";
import { canvasView, layoutOf, type CanvasAuthor, type Proposal, type Screen } from "./canvasData";
import { canvasLines, draftPick, focusFor, draftPart, draftProposal, draftScreen, findScreen, proposalDone, stickerLines, unheard, usesPart } from "./canvasDraw";

const by = { name: "Benjamin", agent: "Agent" };
const now = new Date("2026-12-10T12:00:00Z");
const html = "<h1>Hi</h1>";

const kristian = { name: "Kristian", agent: "Agent", key: "k" };
const drawn = (proposals: Proposal[], screens: Screen[], input: Parameters<typeof draftProposal>[0], author: CanvasAuthor = by, at = now) => {
  const result = draftProposal(input, proposals, author, at);
  if (typeof result === "string") throw new Error(result);
  return { proposals: [...proposals, result.proposal], screens: [...screens, ...result.screens] };
};

describe("drawing on a canvas", () => {
  test("each person's proposals are a column of their own, labelled with their initial and their own count", () => {
    const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Theirs", screens: [{ name: "Home", html }] }, kristian, later(1));
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Both", basedOn: ["k1", "B1"], screens: [{ name: "Home", html }] }, by, later(2));
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Bob's", screens: [{ name: "Home", html }] }, { name: "Bob", key: "b" }, later(3));
    const [one, theirs, both, bobs] = canvas.proposals;
    expect(canvas.proposals.map((proposal) => proposal.label)).toEqual(["B1", "K1", "B2", "Bo1"]);
    expect(both!.basedOn).toEqual([theirs!.id, one!.id]);

    const layout = layoutOf(canvas.proposals, canvas.screens);
    expect(layout.columns.map((column) => column.drawer.name)).toEqual(["Benjamin", "Kristian", "Bob"]);
    const [oneBox, theirsBox, bothBox, bobsBox] = [one, theirs, both, bobs].map((proposal) => layout.proposals.get(proposal!.id)!);
    expect([bothBox!.x === oneBox!.x, bothBox!.y > oneBox!.y, theirsBox!.x > oneBox!.x, bobsBox!.x > theirsBox!.x]).toEqual([true, true, true, true]);
  });

  test("each person's pick stands on one row with everyone else's, and is one of their own", () => {
    const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    let canvas = drawn([], [], { title: "First", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Second", screens: [{ name: "Home", html }] }, by, later(1));
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Third", screens: [{ name: "Home", html }] }, by, later(2));
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Only", screens: [{ name: "Home", html }] }, kristian, later(3));
    canvas = { ...canvas, proposals: canvasView(canvas.proposals, canvas.screens, []).proposals as Proposal[] };
    expect(draftPick("K1", canvas.proposals, by, now)).toBe("K1 is Kristian's: your user picks one of their own");
    const mine = draftPick("B3", canvas.proposals, by, later(4));
    const theirs = draftPick("K1", canvas.proposals, kristian, later(5));
    if (!mine || typeof mine === "string" || !theirs || typeof theirs === "string") throw new Error("no pick");
    const layout = layoutOf(canvas.proposals, canvas.screens, [mine, theirs]);
    const [, , third, only] = canvas.proposals;
    expect(layout.proposals.get(third!.id)!.y).toBe(layout.proposals.get(only!.id)!.y);
    expect(layout.picksRow?.y).toBe(layout.proposals.get(only!.id)!.y);
    // a pick on someone else's proposal, written by hand, counts for nothing
    expect(layoutOf(canvas.proposals, canvas.screens, [{ ...theirs, by }]).picks.size).toBe(0);
  });

  test("in a focus, each reads only their own designs, and everyone's again once it ends", () => {
    let canvas = drawn([], [], { title: "Mine", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Theirs", screens: [{ name: "Home", html }] }, kristian, new Date(now.getTime() + 60_000));
    const proposals = canvasView(canvas.proposals, canvas.screens, []).proposals;
    const focus = focusFor(10, kristian, now);
    const during = canvasLines(proposals, canvas.screens, [], [], by, { focus, now: new Date(now.getTime() + 5 * 60_000) }).join("\n");
    expect(during).toContain("focus, 5 min left (started by Kristian)");
    expect([during.includes('"Mine"'), during.includes('"Theirs"')]).toEqual([true, false]);
    const after = canvasLines(proposals, canvas.screens, [], [], by, { focus, now: new Date(now.getTime() + 11 * 60_000) }).join("\n");
    expect([after.includes("focus,"), after.includes('"Theirs"')]).toEqual([false, true]);
  });

  test("you change only your own; what you take from someone else's is marked, and has to name one there", () => {
    let canvas = drawn([], [], { title: "Theirs", screens: [{ name: "Home", html }] }, kristian);
    expect(draftScreen({ proposal: "K1", name: "Home", html }, canvas.proposals, canvas.screens, by, now)).toBe(`K1 is Kristian's: propose your own on it (basedOn ["K1"]), with data-from="K1" on what you take`);
    expect(draftProposal({ title: "Mine", screens: [{ name: "Home", html: '<nav data-from="Z9">Home</nav>' }] }, canvas.proposals, by, now)).toBe('screens[0] "Home": data-from="Z9": no such proposal — there are K1');
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Mine", basedOn: ["K1"], screens: [{ name: "Home", html: '<nav data-from="K1">Home</nav>' }] });
    expect(canvasLines(canvasView(canvas.proposals, canvas.screens, []).proposals, canvas.screens, [], [], by).join("\n")).toContain('B1 "Mine" on K1, takes from K1, by Agent for Benjamin');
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
      "  B1: the proposal: liked by Benjamin",
      '  B1 · Home: section.hero: liked by Kristian; not liked by Benjamin ("too loud"); Kristian says "what if it were half as tall?"',
    ]);
  });

  test("building on proposals your user has not stickered asks for what they said in the chat, only about those", () => {
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Two", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Both", basedOn: ["B1", "B2"], screens: [{ name: "Home", html }] });
    const [first, , both] = canvas.proposals;
    const liked = { id: "s", kind: "like" as const, by: { name: "Benjamin" }, color: "#000", proposal: first!.id, x: 0, y: 0, at: "1" };
    expect(unheard(both!, canvas.proposals, [], "Benjamin")).toContain("no stickers on B1, B2");
    expect(unheard(both!, canvas.proposals, [liked], "Benjamin")).toContain("no stickers on B2:");
    expect(unheard(both!, canvas.proposals, [liked], "Kristian")).toContain("no stickers on B1, B2");
    expect(unheard(first!, canvas.proposals, [], "Benjamin")).toBe("");
  });

  test("a canvas reads the stickers put down since your newest proposal, on it or on anyone's; the older ones counted, all of them when asked", () => {
    let canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Two", basedOn: ["B1"], screens: [{ name: "Home", html }] }, by, new Date("2026-12-10T13:00:00Z"));
    canvas = drawn(canvas.proposals, canvas.screens, { title: "Theirs", screens: [{ name: "Home", html }] }, kristian, new Date("2026-12-10T14:00:00Z"));
    const [first, second, theirs] = canvas.proposals;
    const on = (proposalId: string, note: string, at: string) => ({ id: at, kind: "comment" as const, note, by: { name: "Benjamin" }, color: "#000", proposal: proposalId, x: 0, y: 0, at });
    const stickers = [on(first!.id, "old thought", "2026-12-10T12:30:00Z"), on(second!.id, "new thought", "2026-12-10T13:30:00Z"), on(theirs!.id, "take their header", "2026-12-10T15:00:00Z")];
    const fresh = canvasLines(canvas.proposals, canvas.screens, [], stickers, by).join("\n");
    expect([fresh.includes("new thought"), fresh.includes("take their header"), fresh.includes("old thought"), fresh.includes("1 older stickers")]).toEqual([true, true, false, true]);
    expect(canvasLines(canvas.proposals, canvas.screens, [], stickers, by, { allStickers: true }).join("\n")).toContain("old thought");
  });

  test("building on a proposal that is not there is refused, naming the ones that are", () => {
    const canvas = drawn([], [], { title: "One", screens: [{ name: "Home", html }] });
    expect(draftProposal({ title: "Next", basedOn: ["Q"], screens: [{ name: "Home", html }] }, canvas.proposals, by, now)).toBe('no proposal "Q" — there are B1');
  });

  test("a screen added at a place in the flow moves the later ones along; a redraw keeps its place", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Home", html }, { name: "Watch", html }] });
    const added = draftScreen({ proposal: "b1", name: "Search", position: 1, html }, canvas.proposals, canvas.screens, by, now);
    if (typeof added === "string") throw new Error(added);
    expect(added.screen.order).toBe(1);
    expect(added.moved.map((screen) => [screen.name, screen.order])).toEqual([["Watch", 2]]);

    const redrawn = draftScreen({ proposal: "B1", name: "watch", html }, canvas.proposals, canvas.screens, by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect([redrawn.redrawn, redrawn.screen.name, redrawn.screen.order, redrawn.moved.length]).toEqual([true, "Watch", 1, 0]);
  });

  test("a screen drawn in passes goes from outline to rough to detail", () => {
    const outlined = draftProposal({ title: "Focus", screens: [{ name: "Home" }, { name: "Watch" }] }, [], by, now);
    if (typeof outlined === "string") throw new Error(outlined);
    expect(outlined.screens.map((screen) => [screen.name, screen.stage, screen.html])).toEqual([["Home", "outline", ""], ["Watch", "outline", ""]]);
    expect(proposalDone(outlined.proposal, outlined.screens)).toBe('outlined proposal B1 "Focus": Home → Watch. Next: draw B1/Home, B1/Watch one at a time, rough: true for its shapes, then again without rough for the detail');

    const rough = draftScreen({ proposal: "B1", name: "Home", html: "<main></main>", css: ".btn{background:grey}", rough: true }, [outlined.proposal], outlined.screens, by, now);
    if (typeof rough === "string") throw new Error(rough);
    expect([rough.screen.stage, rough.screen.order]).toEqual(["rough", 0]);

    const detailed = draftScreen({ proposal: "B1", name: "Home", edits: [{ find: "<main></main>", replace: "<main>Saved for later</main>" }] }, [outlined.proposal], [rough.screen, outlined.screens[1]!], by, now);
    if (typeof detailed === "string") throw new Error(detailed);
    expect([detailed.screen.stage, detailed.screen.html]).toEqual([undefined, "<main>Saved for later</main>"]);

    // new html for the detail leaves the rough's css behind
    const redrawn = draftScreen({ proposal: "B1", name: "Home", html: "<main><a class=btn>Save</a></main>" }, [outlined.proposal], [rough.screen, outlined.screens[1]!], by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect(redrawn.screen.css ?? "").toBe("");
  });

  test("a screen is found as label/name, whatever the case", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Watch · Comments", html }] });
    const found = findScreen("b1/watch · comments", canvas.proposals, canvas.screens);
    expect(typeof found === "string" ? found : found.screen.name).toBe("Watch · Comments");
  });

  test("an edit changes the one place its text names; text found twice or not at all is refused", () => {
    const canvas = drawn([], [], { title: "Flow", screens: [{ name: "Home", html: "<nav>Home</nav><button>Save</button><button>Save</button>", css: "nav { color: red }" }] });
    const edited = draftScreen({ proposal: "B1", name: "Home", edits: [{ find: "<nav>Home</nav>", replace: "<nav>Start</nav>" }, { find: "red", replace: "blue", in: "css" }] }, canvas.proposals, canvas.screens, by, now);
    if (typeof edited === "string") throw new Error(edited);
    expect([edited.screen.html, edited.screen.css]).toEqual(["<nav>Start</nav><button>Save</button><button>Save</button>", "nav { color: blue }"]);

    expect(draftScreen({ proposal: "B1", name: "Home", edits: [{ find: "<button>Save</button>", replace: "" }] }, canvas.proposals, canvas.screens, by, now)).toBe("edits[0]: its 'find' is 2 times in the html — make it text that occurs once");
    expect(draftScreen({ proposal: "B1", name: "Home", edits: [{ find: "Share", replace: "" }] }, canvas.proposals, canvas.screens, by, now)).toBe("edits[0]: its 'find' is not in the html — make it text that occurs once");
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
    const refused = draftScreen({ proposal: "B1", name: "Watch", html: '<part name="comment" name="ingrid"></part>' }, proposals, [], by, now);
    expect(refused).toMatch(/says name twice/);
  });
});
