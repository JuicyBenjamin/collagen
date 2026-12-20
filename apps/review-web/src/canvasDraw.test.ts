import { describe, expect, test } from "vitest";
import { canvasView, layoutOf, type CanvasAuthor, type Row, type Frame } from "./canvasData";
import { canvasLines, draftFavorite, focusFor, draftPart, draftRow, draftFrame, findFrame, rowDone, stickerLines, unheard, usesPart } from "./canvasDraw";

const by = { name: "Benjamin", agent: "Agent" };
const now = new Date("2026-12-10T12:00:00Z");
const html = "<h1>Hi</h1>";

const kristian = { name: "Kristian", agent: "Agent", key: "k" };
const drawn = (rows: Row[], frames: Frame[], input: Parameters<typeof draftRow>[0], author: CanvasAuthor = by, at = now) => {
  const result = draftRow(input, rows, author, at);
  if (typeof result === "string") throw new Error(result);
  return { rows: [...rows, result.row], frames: [...frames, ...result.frames] };
};

describe("drawing on a canvas", () => {
  test("each person's rows are a column of their own, labelled with their initial and their own count", () => {
    const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    let canvas = drawn([], [], { title: "One", frames: [{ name: "Home", html }] });
    canvas = drawn(canvas.rows, canvas.frames, { title: "Theirs", frames: [{ name: "Home", html }] }, kristian, later(1));
    canvas = drawn(canvas.rows, canvas.frames, { title: "Both", basedOn: ["k1", "B1"], frames: [{ name: "Home", html }] }, by, later(2));
    canvas = drawn(canvas.rows, canvas.frames, { title: "Bob's", frames: [{ name: "Home", html }] }, { name: "Bob", key: "b" }, later(3));
    const [one, theirs, both, bobs] = canvas.rows;
    expect(canvas.rows.map((row) => row.label)).toEqual(["B1", "K1", "B2", "Bo1"]);
    expect(both!.basedOn).toEqual([theirs!.id, one!.id]);

    const layout = layoutOf(canvas.rows, canvas.frames);
    expect(layout.columns.map((column) => column.drawer.name)).toEqual(["Benjamin", "Kristian", "Bob"]);
    const [oneBox, theirsBox, bothBox, bobsBox] = [one, theirs, both, bobs].map((row) => layout.rows.get(row!.id)!);
    expect([bothBox!.x === oneBox!.x, bothBox!.y > oneBox!.y, theirsBox!.x > oneBox!.x, bobsBox!.x > theirsBox!.x]).toEqual([true, true, true, true]);
  });

  test("each person's favorite stands on one row with everyone else's, and is one of their own", () => {
    const later = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    let canvas = drawn([], [], { title: "First", frames: [{ name: "Home", html }] });
    canvas = drawn(canvas.rows, canvas.frames, { title: "Second", frames: [{ name: "Home", html }] }, by, later(1));
    canvas = drawn(canvas.rows, canvas.frames, { title: "Third", frames: [{ name: "Home", html }] }, by, later(2));
    canvas = drawn(canvas.rows, canvas.frames, { title: "Only", frames: [{ name: "Home", html }] }, kristian, later(3));
    canvas = { ...canvas, rows: canvasView(canvas.rows, canvas.frames, []).rows as Row[] };
    expect(draftFavorite("K1", canvas.rows, by, now)).toBe("K1 is Kristian's: a favorite is one of your user's own rows");
    const mine = draftFavorite("B3", canvas.rows, by, later(4));
    const theirs = draftFavorite("K1", canvas.rows, kristian, later(5));
    if (!mine || typeof mine === "string" || !theirs || typeof theirs === "string") throw new Error("no favorite");
    const layout = layoutOf(canvas.rows, canvas.frames, [mine, theirs]);
    const [, , third, only] = canvas.rows;
    expect(layout.rows.get(third!.id)!.y).toBe(layout.rows.get(only!.id)!.y);
    expect(layout.favoritesBand?.y).toBe(layout.rows.get(only!.id)!.y);
    // a favorite on someone else's row, written by hand, counts for nothing
    expect(layoutOf(canvas.rows, canvas.frames, [{ ...theirs, by }]).favorites.size).toBe(0);
  });

  test("in private mode, each reads only their own rows, and everyone's again once it ends", () => {
    let canvas = drawn([], [], { title: "Mine", frames: [{ name: "Home", html }] });
    canvas = drawn(canvas.rows, canvas.frames, { title: "Theirs", frames: [{ name: "Home", html }] }, kristian, new Date(now.getTime() + 60_000));
    const rows = canvasView(canvas.rows, canvas.frames, []).rows;
    const focus = focusFor(10, kristian, now);
    const during = canvasLines(rows, canvas.frames, [], [], by, { focus, now: new Date(now.getTime() + 5 * 60_000) }).join("\n");
    expect(during).toContain("private mode, 5 min left (started by Kristian)");
    expect([during.includes('"Mine"'), during.includes('"Theirs"')]).toEqual([true, false]);
    const after = canvasLines(rows, canvas.frames, [], [], by, { focus, now: new Date(now.getTime() + 11 * 60_000) }).join("\n");
    expect([after.includes("focus,"), after.includes('"Theirs"')]).toEqual([false, true]);
  });

  test("you change only your own; what you take from someone else's is marked, and has to name one there", () => {
    let canvas = drawn([], [], { title: "Theirs", frames: [{ name: "Home", html }] }, kristian);
    expect(draftFrame({ row: "K1", name: "Home", html }, canvas.rows, canvas.frames, by, now)).toBe(`K1 is Kristian's: propose your own on it (basedOn ["K1"]), with data-from="K1" on what you take`);
    expect(draftRow({ title: "Mine", frames: [{ name: "Home", html: '<nav data-from="Z9">Home</nav>' }] }, canvas.rows, by, now)).toBe('frames[0] "Home": data-from="Z9": no such row — there are K1');
    canvas = drawn(canvas.rows, canvas.frames, { title: "Mine", basedOn: ["K1"], frames: [{ name: "Home", html: '<nav data-from="K1">Home</nav>' }] });
    expect(canvasLines(canvasView(canvas.rows, canvas.frames, []).rows, canvas.frames, [], [], by).join("\n")).toContain('B1 "Mine" on K1, takes from K1, by Agent for Benjamin');
  });

  test("stickers read one line per place: who upvoted and who downvoted, why, and what is said there", () => {
    const canvas = drawn([], [], { title: "One", frames: [{ name: "Home", html }] });
    const [row] = canvas.rows;
    const [frame] = canvas.frames;
    const sticker = (kind: "upvote" | "downvote" | "comment", name: string, at: string, element?: string, note?: string) => ({
      id: `${name}-${at}`, kind, by: { name }, color: "#000", row: row!.id, x: 0, y: 0, at,
      ...(note ? { note } : {}),
      ...(element ? { frame: frame!.id, element: { path: "0.1", name: element } } : {}),
    });
    const stickers = [
      sticker("upvote", "Benjamin", "1"),
      sticker("downvote", "Benjamin", "2", "section.hero", "too loud"),
      sticker("upvote", "Kristian", "3", "section.hero"),
      sticker("comment", "Kristian", "4", "section.hero", "what if it were half as tall?"),
    ];
    expect(stickerLines(stickers, canvas.rows, canvas.frames, [])).toEqual([
      "stickers (build on what is upvoted, leave out what is downvoted, answer what is said; what one sits on is what it means):",
      "  B1: the row: upvoted by Benjamin",
      '  B1 · Home: section.hero: upvoted by Kristian; downvoted by Benjamin ("too loud"); Kristian says "what if it were half as tall?"',
    ]);
  });

  test("building on rows your user has not stickered asks for what they said in the chat, only about those", () => {
    let canvas = drawn([], [], { title: "One", frames: [{ name: "Home", html }] });
    canvas = drawn(canvas.rows, canvas.frames, { title: "Two", frames: [{ name: "Home", html }] });
    canvas = drawn(canvas.rows, canvas.frames, { title: "Both", basedOn: ["B1", "B2"], frames: [{ name: "Home", html }] });
    const [first, , both] = canvas.rows;
    const upvoted = { id: "s", kind: "upvote" as const, by: { name: "Benjamin" }, color: "#000", row: first!.id, x: 0, y: 0, at: "1" };
    expect(unheard(both!, canvas.rows, [], "Benjamin")).toContain("no stickers on B1, B2");
    expect(unheard(both!, canvas.rows, [upvoted], "Benjamin")).toContain("no stickers on B2:");
    expect(unheard(both!, canvas.rows, [upvoted], "Kristian")).toContain("no stickers on B1, B2");
    expect(unheard(first!, canvas.rows, [], "Benjamin")).toBe("");
  });

  test("a canvas reads the stickers put down since your newest row, on it or on anyone's; the older ones counted, all of them when asked", () => {
    let canvas = drawn([], [], { title: "One", frames: [{ name: "Home", html }] });
    canvas = drawn(canvas.rows, canvas.frames, { title: "Two", basedOn: ["B1"], frames: [{ name: "Home", html }] }, by, new Date("2026-12-10T13:00:00Z"));
    canvas = drawn(canvas.rows, canvas.frames, { title: "Theirs", frames: [{ name: "Home", html }] }, kristian, new Date("2026-12-10T14:00:00Z"));
    const [first, second, theirs] = canvas.rows;
    const on = (rowId: string, note: string, at: string) => ({ id: at, kind: "comment" as const, note, by: { name: "Benjamin" }, color: "#000", row: rowId, x: 0, y: 0, at });
    const stickers = [on(first!.id, "old thought", "2026-12-10T12:30:00Z"), on(second!.id, "new thought", "2026-12-10T13:30:00Z"), on(theirs!.id, "take their header", "2026-12-10T15:00:00Z")];
    const fresh = canvasLines(canvas.rows, canvas.frames, [], stickers, by).join("\n");
    expect([fresh.includes("new thought"), fresh.includes("take their header"), fresh.includes("old thought"), fresh.includes("1 older stickers")]).toEqual([true, true, false, true]);
    expect(canvasLines(canvas.rows, canvas.frames, [], stickers, by, { allStickers: true }).join("\n")).toContain("old thought");
  });

  test("building on a row that is not there is refused, naming the ones that are", () => {
    const canvas = drawn([], [], { title: "One", frames: [{ name: "Home", html }] });
    expect(draftRow({ title: "Next", basedOn: ["Q"], frames: [{ name: "Home", html }] }, canvas.rows, by, now)).toBe('no row "Q" — there are B1');
  });

  test("a frame added at a place in the flow moves the later ones along; a redraw keeps its place", () => {
    const canvas = drawn([], [], { title: "Flow", frames: [{ name: "Home", html }, { name: "Watch", html }] });
    const added = draftFrame({ row: "b1", name: "Search", position: 1, html }, canvas.rows, canvas.frames, by, now);
    if (typeof added === "string") throw new Error(added);
    expect(added.frame.order).toBe(1);
    expect(added.moved.map((frame) => [frame.name, frame.order])).toEqual([["Watch", 2]]);

    const redrawn = draftFrame({ row: "B1", name: "watch", html }, canvas.rows, canvas.frames, by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect([redrawn.redrawn, redrawn.frame.name, redrawn.frame.order, redrawn.moved.length]).toEqual([true, "Watch", 1, 0]);
  });

  test("a frame drawn in passes goes from outline to rough to detail", () => {
    const outlined = draftRow({ title: "Focus", frames: [{ name: "Home" }, { name: "Watch" }] }, [], by, now);
    if (typeof outlined === "string") throw new Error(outlined);
    expect(outlined.frames.map((frame) => [frame.name, frame.stage, frame.html])).toEqual([["Home", "outline", ""], ["Watch", "outline", ""]]);
    expect(rowDone(outlined.row, outlined.frames)).toBe('outlined row B1 "Focus": Home → Watch. Next: draw B1/Home, B1/Watch one at a time, rough: true for its shapes, then again without rough for the detail');

    const rough = draftFrame({ row: "B1", name: "Home", html: "<main></main>", css: ".btn{background:grey}", rough: true }, [outlined.row], outlined.frames, by, now);
    if (typeof rough === "string") throw new Error(rough);
    expect([rough.frame.stage, rough.frame.order]).toEqual(["rough", 0]);

    const detailed = draftFrame({ row: "B1", name: "Home", edits: [{ find: "<main></main>", replace: "<main>Saved for later</main>" }] }, [outlined.row], [rough.frame, outlined.frames[1]!], by, now);
    if (typeof detailed === "string") throw new Error(detailed);
    expect([detailed.frame.stage, detailed.frame.html]).toEqual([undefined, "<main>Saved for later</main>"]);

    // new html for the detail leaves the rough's css behind
    const redrawn = draftFrame({ row: "B1", name: "Home", html: "<main><a class=btn>Save</a></main>" }, [outlined.row], [rough.frame, outlined.frames[1]!], by, now);
    if (typeof redrawn === "string") throw new Error(redrawn);
    expect(redrawn.frame.css ?? "").toBe("");
  });

  test("a frame is found as label/name, whatever the case", () => {
    const canvas = drawn([], [], { title: "Flow", frames: [{ name: "Watch · Comments", html }] });
    const found = findFrame("b1/watch · comments", canvas.rows, canvas.frames);
    expect(typeof found === "string" ? found : found.frame.name).toBe("Watch · Comments");
  });

  test("an edit changes the one place its text names; text found twice or not at all is refused", () => {
    const canvas = drawn([], [], { title: "Flow", frames: [{ name: "Home", html: "<nav>Home</nav><button>Save</button><button>Save</button>", css: "nav { color: red }" }] });
    const edited = draftFrame({ row: "B1", name: "Home", edits: [{ find: "<nav>Home</nav>", replace: "<nav>Start</nav>" }, { find: "red", replace: "blue", in: "css" }] }, canvas.rows, canvas.frames, by, now);
    if (typeof edited === "string") throw new Error(edited);
    expect([edited.frame.html, edited.frame.css]).toEqual(["<nav>Start</nav><button>Save</button><button>Save</button>", "nav { color: blue }"]);

    expect(draftFrame({ row: "B1", name: "Home", edits: [{ find: "<button>Save</button>", replace: "" }] }, canvas.rows, canvas.frames, by, now)).toBe("edits[0]: its 'find' is 2 times in the html — make it text that occurs once");
    expect(draftFrame({ row: "B1", name: "Home", edits: [{ find: "Share", replace: "" }] }, canvas.rows, canvas.frames, by, now)).toBe("edits[0]: its 'find' is not in the html — make it text that occurs once");
  });

  test("a part is kept by its name whatever the case, and edited in place", () => {
    const written = draftPart({ name: "Top-Bar", html: "<header>WowTube</header>" }, [], by, now);
    if (typeof written === "string") throw new Error(written);
    const edited = draftPart({ name: "top-bar", edits: [{ find: "WowTube", replace: "WowTube Kids" }] }, [written.part], by, now);
    if (typeof edited === "string") throw new Error(edited);
    expect([edited.changed, edited.part.name, edited.part.html]).toEqual([true, "Top-Bar", "<header>WowTube Kids</header>"]);
  });

  test("a part put in through another part counts as used by the frame", () => {
    const parts = [
      { name: "masthead", html: '<header><part name="bell"></part></header>', by, at: now.toISOString() },
      { name: "bell", html: "<svg></svg>", by, at: now.toISOString() },
    ];
    expect([usesPart('<part name="masthead"></part>', "bell", parts), usesPart("<main></main>", "bell", parts)]).toEqual([true, false]);
  });

  test("a <part> that says name twice is refused: the second would be lost", () => {
    const { rows } = drawn([], [], { title: "Library", frames: [{ name: "Home", html }] });
    const refused = draftFrame({ row: "B1", name: "Watch", html: '<part name="comment" name="ingrid"></part>' }, rows, [], by, now);
    expect(refused).toMatch(/says name twice/);
  });
});
