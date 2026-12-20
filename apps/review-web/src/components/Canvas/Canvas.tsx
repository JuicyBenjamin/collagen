import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { createAgent, registerTools } from "@ui-sdk/solid/agent";
import { animate } from "motion";
import { Corner } from "~/components/Corner";
import { Appear } from "~/components/Appear";
import { CANVAS_AGENT, COLUMN_HEAD, finalOf, focusAt, layoutOf, favoritesShown, partKey, versionOf, whoseOf, type AgentDoing, type Box, type CanvasAuthor, type Drawer, type Sticker, type StickerKind } from "~/canvasData";
import { canvasLines, focusStatus, draftFavorite, draftPart, draftRow, focusFor, seenBy, draftFrame, draftSticker, DRAW_HOW, findFrame, newestRow, rowDone, unheard, stickerDone, partSource, frameReadback, stickersAt, stickerWhere, usesPart, type PartInput, type RowInput, type SetFrameInput, type StickerInput } from "~/canvasDraw";
import { place } from "~/place";
import { setFinal } from "~/api";
import { lasting } from "~/lasting";
import { overSocket } from "~/liveSocket";
import { board, type CanvasTools } from "./board";
import { Cursors } from "./components/Cursors";
import { Row } from "./components/Row";
import { Frame, type Source } from "./components/Frame";
import { People, type Person } from "./components/People";
import { StickerGhost, Stickers, type Placed } from "./components/Stickers";
import { Note } from "./components/Note";
import { Tools, type CanvasTool } from "./components/Tools";
import { elementUnder } from "~/canvasPage";
import { joinCanvas } from "./room";
import "./canvas.css";

// A canvas: rows, each a flow of device frames left to right,
// everyone on it live. /room/<room>/canvas/<canvas>. People pan
// and zoom; AIs draw through collagen (draw-row), their cursors
// gliding to the frame they draw, or, when the canvas is open in a
// browser with an agent of its own, through the page: the board's actions,
// handed to that agent over WebMCP (snapshot, query, act). Each frame is
// HTML and CSS in a sandboxed page of its own. Each person's rows are
// a column of their own, named above it; anyone's can be hidden from view,
// on this page only, to work on one's own. Loaded only on this page: Yjs
// stays off the rest.

type CanvasPlace = Extract<NonNullable<typeof place>, { readonly page: "canvas" }>;

/** This page's canvas; null on any other page. */
export const canvasPlace: CanvasPlace | null = place?.page === "canvas" ? place : null;

const { Root: Board, World, Fit, ShowFavorites, ZoomIn, ZoomOut, ZoomReset } = createParts(board, {
  root: "div",
  world: "div",
  fit: "button",
  showFavorites: "button",
  zoomIn: "button",
  zoomOut: "button",
  zoomReset: "button",
});

/** Whoever runs in the browser the canvas is open in, drawing for its person. */
/** How long "drawing …" shows before it says it drew it. */
const AGENT_DRAWS_MS = 1500;

export function CanvasApp(props: { readonly place: CanvasPlace }): JSX.Element {
  const room = joinCanvas(props.place.canvas, props.place.self);
  onCleanup(room.leave);
  const agent = createAgent();
  // a browser without WebMCP registers nothing; window.agent is the same bridge from the console
  onCleanup(registerTools(agent, { allow: (step) => !step.confirm }));
  Object.assign(window, { agent });
  document.title = `${props.place.name} — canvas`;
  const [zoom, setZoom] = createSignal(0.25);
  // a clock for the focus: it ticks while one goes on
  const [now, setNow] = createSignal(new Date());
  const ticking = setInterval(() => {
    if (room.focus() && Date.parse(room.focus()!.until) > now().getTime() - 1000) setNow(new Date());
  }, 1000);
  onCleanup(() => clearInterval(ticking));
  const focusing = createMemo(() => focusAt(room.focus(), now()));
  // an address with a row in it (/B3, /B3/Home) shows just that row, or that frame of it
  const at = props.place.at;
  const atRow = createMemo(() => (at ? room.rows().find((row) => row.label.toLowerCase() === at.row.toLowerCase()) : undefined));
  const inView = createMemo(() =>
    at
      ? { rows: atRow() ? [atRow()!] : [], frames: room.frames().filter((frame) => frame.row === atRow()?.id && (at.frame === undefined || frame.name.toLowerCase() === at.frame.toLowerCase())) }
      : { rows: room.rows(), frames: room.frames() },
  );
  const layout = createMemo(() => layoutOf(inView().rows, inView().frames, at ? [] : favoritesShown(room.favorites(), focusing(), now())));
  const final = createMemo(() => finalOf(room.finals(), room.rows()));
  // who may set the final row, as the canvas's ticket changes hands
  const [setters, setSetters] = createSignal<ReadonlyArray<string>>([]);
  void (async () => {
    for await (const now of lasting(() => overSocket("final", props.place.canvas))) setSetters(now);
  })();
  const mayFinal = () => setters().includes(props.place.self.key);
  const whose = createMemo(() => whoseOf(room.rows()));
  // each person's favorite, shown on its star even while a focus keeps the band away
  const favoriteIds = createMemo(() => new Set(layoutOf(room.rows(), [], room.favorites()).favorites.values()));
  const by: CanvasAuthor = { name: props.place.self.name, agent: CANVAS_AGENT, key: props.place.self.key, color: props.place.self.color };
  const mineKey = () => whose()(by);
  // whose rows are out of view here, kept for this canvas in this browser
  const hiddenKey = `collagen.canvas.${props.place.canvas}.hidden`;
  const [turnedOff, setTurnedOff] = createSignal<ReadonlySet<string>>(new Set(JSON.parse(localStorage.getItem(hiddenKey) ?? "[]") as string[]));
  const hide = (keys: ReadonlySet<string>) => {
    setTurnedOff(keys);
    localStorage.setItem(hiddenKey, JSON.stringify([...keys]));
  };
  // focus mode hides everyone else's columns: they fade out before they go,
  // and fade back in once it ends, with one line saying so
  const [hidesOthers, setHidesOthers] = createSignal(focusing() !== undefined);
  const [ended, setEnded] = createSignal(false);
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const others = () => [...document.querySelectorAll<HTMLElement>("[data-who]")].filter((element) => element.dataset.who !== mineKey());
  const fade = (elements: ReadonlyArray<HTMLElement>, to: number) =>
    still.matches || elements.length === 0 ? Promise.resolve() : Promise.race([animate([...elements], { opacity: to === 0 ? [1, 0] : [0, 1] }, { duration: 0.2 }).then(() => undefined), new Promise<void>((done) => setTimeout(done, 400))]);
  /** Out of view: what the person turned off, and while focus mode goes on, everyone else's. */
  const hidden = createMemo((): ReadonlySet<string> => (hidesOthers() ? new Set(layout().columns.map((column) => column.drawer.key).filter((key) => key !== mineKey())) : turnedOff()));
  // focus mode starting or ending changes what is in view: the view follows
  let wasFocusing = focusing() !== undefined;
  createEffect(
    () => focusing() !== undefined,
    (on) => {
      if (on === wasFocusing) return;
      wasFocusing = on;
      if (on) {
        setEnded(false);
        void fade(others(), 0).then(() => {
          if (!wasFocusing) return;
          setHidesOthers(true);
          requestAnimationFrame(() => fit?.click());
        });
        return;
      }
      setHidesOthers(false);
      setEnded(true);
      setTimeout(() => setEnded(false), 5000);
      requestAnimationFrame(() => {
        void fade(others(), 1);
        fit?.click();
      });
    },
  );
  const shownIds = createMemo(() => new Set(room.rows().filter((row) => !hidden().has(whose()(row.by))).map((row) => row.id)));
  /** A person's colour: theirs as kept, or as their cursor has it, for what was drawn before colours were kept. */
  const colorOf = (drawer: Pick<Drawer, "name" | "color">) =>
    drawer.color ?? (drawer.name === props.place.self.name ? props.place.self.color : room.others().find((present) => present.name === drawer.name)?.color) ?? "var(--color-base-content)";
  const sourceOf = (label: string): Source | undefined => {
    const found = room.rows().find((row) => row.label.toLowerCase() === label.toLowerCase());
    return found ? { label: found.label, name: found.by.name, color: colorOf(layout().columns.find((column) => column.drawer.key === whose()(found.by))?.drawer ?? found.by) } : undefined;
  };
  // in the order the layout reads, so the page reads as it looks
  const rows = createMemo(() => {
    const byId = new Map(room.rows().map((row) => [row.id, row]));
    return [...layout().rows.keys()].flatMap((id) => (shownIds().has(id) ? (byId.get(id) ?? []) : []));
  });
  const frames = createMemo(() => {
    const byId = new Map(room.frames().map((frame) => [frame.id, frame]));
    return [...layout().frames.keys()].flatMap((id) => byId.get(id) ?? []).filter((frame) => shownIds().has(frame.row));
  });
  /** The favorites band under the favorites in view only: one turned off takes its stretch of the band with it. */
  const favoritesBand = createMemo((): Box | undefined => {
    const band = layout().favoritesBand;
    if (!band) return undefined;
    const boxes = [...layout().favorites].filter(([key]) => !hidden().has(key)).flatMap(([, id]) => layout().rows.get(id) ?? []);
    if (boxes.length === 0) return undefined;
    const left = Math.min(...boxes.map((box) => box.x));
    return { ...band, x: left, width: Math.max(...boxes.map((box) => box.x + box.width)) - left };
  });
  /** What Fit brings into view: the columns showing. */
  const shownBounds = createMemo((): Box => {
    const boxes = layout().columns.filter((column) => !hidden().has(column.drawer.key)).map((column) => column.box);
    if (boxes.length === 0) return layout().bounds;
    const left = Math.min(...boxes.map((box) => box.x));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const top = Math.min(...boxes.map((box) => box.y));
    return { x: left, y: top, width: right - left, height: Math.max(...boxes.map((box) => box.y + box.height)) - top };
  });
  // the whole canvas in view once it has something on it, and again as the
  // window takes its size (a pane beside a chat opens hidden), until the
  // person moves the view themselves
  let fit: HTMLButtonElement | undefined;
  let surface: HTMLDivElement | undefined;
  let moved = false;
  /** The window size it last fitted at: a redraw at the same size keeps the view where it is. */
  let fittedAt = "";
  const fitWhole = () => {
    const size = surface ? `${surface.clientWidth}×${surface.clientHeight}` : "";
    if (moved || layout().bounds.width === 0 || !surface?.clientWidth || size === fittedAt) return;
    fittedAt = size;
    fit?.click();
  };
  createEffect(
    () => layout().bounds.width > 0,
    (drawn) => {
      if (drawn) requestAnimationFrame(fitWhole);
    },
  );
  const resized = new ResizeObserver(() => requestAnimationFrame(fitWhole));
  onCleanup(() => resized.disconnect());
  const held = (element: HTMLDivElement) => {
    surface = element;
    resized.observe(element);
    for (const kind of ["pointerdown", "wheel", "keydown"] as const) element.addEventListener(kind, () => (moved = true), { capture: true });
    element.addEventListener("pointerdown", press, { capture: true });
    element.addEventListener("pointerup", letGo);
    element.addEventListener("pointercancel", () => setGrip(null));
    element.addEventListener("pointermove", (event) => setOverChrome(event.target instanceof Element && event.target.closest("[data-no-pan]") !== null));
  };
  // the people here, each with their AIs under them
  const people = createMemo(() => {
    const byName = new Map<string, { color: string; agents: Set<string> }>();
    for (const present of room.others()) {
      const person = byName.get(present.name) ?? { color: present.color, agents: new Set<string>() };
      if (present.agent) person.agents.add(present.agent);
      byName.set(present.name, person);
    }
    byName.delete(props.place.self.name);
    return [...byName].map(([name, person]) => ({ name, color: person.color, agents: [...person.agents] }));
  });
  // the browser's agent works where everyone can see it: its cursor goes to what it reads or draws
  let done: ReturnType<typeof setTimeout> | undefined;
  // the word goes once the action is done; the cursor stays where it was
  const agentAt = (box: Box | undefined, doing: AgentDoing) => {
    clearTimeout(done);
    room.agentAt(CANVAS_AGENT, box ? { cursor: { x: box.x + box.width / 2, y: box.y }, looking: box, doing } : { doing });
    done = setTimeout(() => room.agentAt(CANVAS_AGENT, box ? { cursor: { x: box.x + box.width / 2, y: box.y } } : {}), AGENT_DRAWS_MS);
  };
  const favoriteDone = (favorite: ReturnType<typeof draftFavorite>) => {
    if (favorite === null) return "took back your user's favorite";
    if (typeof favorite === "string") return favorite;
    const label = room.rows().find((row) => row.id === favorite.row)?.label;
    const others = room.rows().filter((row) => [...layout().favorites.values()].includes(row.id) && row.id !== favorite.row);
    return `${label} is your user's favorite${others.length > 0 ? `, beside ${others.map((row) => `${row.label} (${row.by.name})`).join(", ")}` : ""}`;
  };
  const tools: CanvasTools = {
    read: (allStickers) => {
      const newestBox = allStickers ? undefined : layout().rows.get(newestRow(seenBy(room.rows(), by, room.focus(), new Date()), by)?.id ?? "");
      agentAt(newestBox ?? (layout().bounds.width > 0 ? layout().bounds : undefined), "reading");
      return [`"${props.place.name}":`, ...(room.rows().length > 0 ? canvasLines(room.rows(), room.frames(), room.parts(), room.stickers(), by, { allStickers, favorites: layout().favorites, focus: room.focus(), now: new Date() }) : ["nothing yet — drawRow draws a row"]), "", "To draw, call howToDraw once: how a frame is written, and the parts frames share."].join("\n");
    },
    howToDraw: () => DRAW_HOW.join("\n"),
    readFrame: (ref, source) => {
      const found = findFrame(ref, seenBy(room.rows(), by, room.focus(), new Date()), room.frames());
      if (typeof found === "string") return `failed: ${found}`;
      agentAt(layout().frames.get(found.frame.id), "reading");
      return frameReadback(found.row, found.frame, room.parts(), room.measureOf(found.frame.id), source, "not measured yet: the page is still drawing it — ask again in a moment");
    },
    drawRow: (input) => {
      const drafted = draftRow(input as RowInput, room.rows(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const placed = layoutOf([...room.rows(), drafted.row], [...room.frames(), ...drafted.frames], favoritesShown(room.favorites(), room.focus(), new Date()));
      agentAt(placed.rows.get(drafted.row.id), "drawing");
      room.draw(drafted.row, drafted.frames);
      const done = `${rowDone(drafted.row, drafted.frames)}.${unheard(drafted.row, room.rows(), room.stickers(), props.place.self.name)}`;
      return drafted.frames.some((frame) => frame.stage === "outline") ? done : `${done} readFrame "${drafted.row.label}/${drafted.frames[0]!.name}" says how each came out, once the page has drawn it.`;
    },
    setFrame: (input) => {
      const drafted = draftFrame(input as SetFrameInput, room.rows(), room.frames(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const ref = `${drafted.row.label}/${drafted.frame.name}`;
      const changed = new Set([...drafted.moved, drafted.frame].map((frame) => frame.id));
      const placed = layoutOf(room.rows(), [...room.frames().filter((frame) => !changed.has(frame.id)), ...drafted.moved, drafted.frame], favoritesShown(room.favorites(), room.focus(), new Date()));
      agentAt(placed.frames.get(drafted.frame.id), "drawing");
      room.draw(null, [...drafted.moved, drafted.frame]);
      return `${drafted.redrawn ? "redrew" : "added"} ${ref}. readFrame "${ref}" says how it came out, once the page has drawn it.`;
    },
    setPart: (input) => {
      const drafted = draftPart(input as PartInput, room.parts(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const name = partKey(drafted.part.name);
      const after = [...room.parts().filter((part) => partKey(part.name) !== name), drafted.part];
      const using = room.frames().filter((frame) => usesPart(frame.html, name, after));
      agentAt(layout().bounds.width > 0 ? layout().bounds : undefined, "drawing");
      room.putPart(drafted.part);
      const where = !drafted.part.html ? `: its CSS reaches every frame${room.frames().length > 0 ? "; readFrame says how each came out, once the page has drawn it" : ""}` : using.length > 0 ? `, in ${using.length} frames: readFrame says how each came out, once the page has drawn it` : `: put it in a frame with <part name="${drafted.part.name}"></part>`;
      return `${drafted.changed ? "changed" : "wrote"} part ${drafted.part.name}${where}.`;
    },
    readPart: (name) => {
      const part = room.parts().find((each) => partKey(each.name) === partKey(String(name ?? "")));
      return part ? partSource(part, room.frames(), room.parts()) : `failed: no part "${name}" — the canvas has ${room.parts().map((each) => each.name).join(", ") || "none"}`;
    },
    placeSticker: (input) => {
      const drafted = draftSticker(input as StickerInput, { rows: room.rows(), frames: room.frames(), parts: room.parts(), stickers: room.stickers(), rowBoxes: layout().rows }, room.measureOf, by, props.place.self.color, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const placed = placedOf(drafted);
      if (placed) agentAt({ x: placed.x - 16, y: placed.y - 16, width: 32, height: 32 }, "looking");
      room.putSticker(drafted);
      return `${stickerDone(drafted)}: ${stickerWhere(drafted, room.rows(), room.frames(), room.parts())}`;
    },
    removeSticker: (input) => {
      const mine = stickersAt(input as StickerInput, room.stickers(), room.rows(), room.frames(), props.place.self.name);
      if (typeof mine === "string") return `failed: ${mine}`;
      for (const sticker of mine) room.takeSticker(sticker.id);
      return `took off ${mine.length === 1 ? "1 sticker" : `${mine.length} stickers`}`;
    },
    final: (label) => setFinal(props.place.canvas, label),
    favorite: (label) => {
      const drafted = draftFavorite(label, room.rows(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      room.putFavorite(mineKey(), drafted);
      return favoriteDone(drafted);
    },
    focus: (minutes) => {
      if (minutes === null) {
        room.setFocus(null);
        return "focus mode off: everyone's rows show again on every page";
      }
      const focus = focusFor(minutes, by, new Date());
      room.setFocus(focus);
      return `focus mode until ${focus.until}: everyone else's rows are hidden on every page till then`;
    },
    favoritesBox: () => layout().favoritesBand ?? "no favorites yet — setFavorite stars one of your user's own rows",
    boxOf: (ref) => {
      const found = findFrame(ref, room.rows(), room.frames());
      if (typeof found === "string") return found;
      const box = layout().frames.get(found.frame.id);
      if (!box) return `${ref} is not laid out yet`;
      agentAt(box, "looking");
      // an agent showing a frame moves the view as a person would: the fit on load leaves it be
      moved = true;
      return box;
    },
  };
  // stickers: a tool on the right stamps them, put down where the press is let go; what is under one is what it means
  const [tool, setTool] = createSignal<CanvasTool>("move");
  const [pointer, setPointer] = createSignal<{ readonly x: number; readonly y: number } | null>(null);
  const [overChrome, setOverChrome] = createSignal(false);
  /** A sticker under the pointer while the press lasts: a new one, or one of yours being moved. */
  const [grip, setGrip] = createSignal<{ readonly kind: StickerKind; readonly moving?: Sticker; readonly from: { readonly x: number; readonly y: number }; readonly moved: boolean } | null>(null);
  const iframes = new Map<string, HTMLIFrameElement>();
  const inside = (point: { readonly x: number; readonly y: number }, box: Box) => point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height;
  /** A row's panel, as Row draws it around its box. */
  const panelOf = (box: Box): Box => ({ x: box.x - 64, y: box.y - 48, width: box.width + 128, height: box.height + 112 });
  /** Puts a sticker where the point is, or moves one there; nothing when the point is on no row. */
  const stickAt = (point: { readonly x: number; readonly y: number }, kind: StickerKind, moving?: Sticker, note?: string) => {
    const base = moving
      ? { id: moving.id, kind: moving.kind, ...(moving.note ? { note: moving.note } : {}), by: moving.by, color: moving.color, at: moving.at }
      : { id: crypto.randomUUID(), kind, ...(note ? { note } : {}), by: { name: props.place.self.name, key: props.place.self.key }, color: props.place.self.color, at: new Date().toISOString() };
    const frame = frames().find((each) => {
      const box = layout().frames.get(each.id);
      return box && inside(point, box);
    });
    const frameBox = frame && layout().frames.get(frame.id);
    if (frame && frameBox) {
      const document = iframes.get(frame.id)?.contentDocument;
      const element = document?.body ? elementUnder(document, point.x - frameBox.x, point.y - frameBox.y) : null;
      return room.putSticker({ ...base, row: frame.row, frame: frame.id, version: versionOf(frame, room.parts()), ...(element ? { element } : {}), x: point.x - frameBox.x, y: point.y - frameBox.y });
    }
    const row = rows().find((each) => {
      const box = layout().rows.get(each.id);
      return box && inside(point, panelOf(box));
    });
    const rowBox = row && layout().rows.get(row.id);
    if (row && rowBox) room.putSticker({ ...base, row: row.id, x: point.x - rowBox.x, y: point.y - rowBox.y });
  };
  const placedOf = (sticker: Sticker, nth = 0): Placed | null => {
    const origin = sticker.frame === undefined ? layout().rows.get(sticker.row) : layout().frames.get(sticker.frame);
    const on = stickerWhere(sticker, room.rows(), room.frames(), room.parts());
    return origin && on ? { sticker, x: origin.x + sticker.x, y: origin.y + sticker.y, on, nth } : null;
  };
  /** A note being written: for a comment about to go down, or for a sticker already on the canvas. */
  const [writing, setWriting] = createSignal<{ readonly at: { readonly x: number; readonly y: number }; readonly sticker?: Sticker } | null>(null);
  const write = (id: string) => {
    const shown = placed().find((each) => each.sticker.id === id);
    if (shown) setWriting({ at: { x: shown.x, y: shown.y }, sticker: shown.sticker });
  };
  const keepNote = (note: string) => {
    const open = writing();
    setWriting(null);
    if (!open) return;
    if (!open.sticker) return note ? stickAt(open.at, "comment", undefined, note) : undefined;
    if (open.sticker.kind === "comment" && !note) return room.takeSticker(open.sticker.id);
    const { note: _was, ...kept } = open.sticker;
    room.putSticker(note ? { ...kept, note } : kept);
  };
  const placed = createMemo(() => {
    const onSpot = new Map<string, number>();
    return [...room.stickers()]
      .filter((sticker) => shownIds().has(sticker.row))
      .sort((left, other) => left.at.localeCompare(other.at))
      .flatMap((sticker) => {
        const spot = `${sticker.row}/${sticker.frame ?? ""}/${Math.round(sticker.x)}/${Math.round(sticker.y)}`;
        const nth = onSpot.get(spot) ?? 0;
        onSpot.set(spot, nth + 1);
        return placedOf(sticker, nth) ?? [];
      });
  });
  const press = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(".canvas-note")) return;
    // a press anywhere else leaves the note being written as it was
    setWriting(null);
    const handle = target?.closest<HTMLElement>("[data-sticker]");
    const moving = handle ? room.stickers().find((sticker) => sticker.id === handle.dataset.sticker) : undefined;
    const picked = tool();
    const stamp = picked === "move" || picked === "play" || target?.closest("[data-no-pan]") ? null : picked;
    const holds = moving?.kind ?? stamp;
    const at = pointer();
    if (!holds || !at) return;
    // the press holds a sticker; it does not pan
    event.stopImmediatePropagation();
    event.preventDefault();
    surface?.setPointerCapture(event.pointerId);
    setGrip({ kind: holds, ...(moving ? { moving } : {}), from: at, moved: false });
  };
  const letGo = () => {
    const holding = grip();
    if (!holding) return;
    setGrip(null);
    const at = pointer();
    // one of yours pressed and not dragged stays; a comment opens to read and edit
    if (holding.moving && !holding.moved) return holding.moving.kind === "comment" ? write(holding.moving.id) : undefined;
    // a comment goes down once it is written
    if (at && holding.kind === "comment" && !holding.moving) return setWriting({ at });
    if (at) stickAt(at, holding.kind, holding.moving);
  };
  const follow = (point: { readonly x: number; readonly y: number } | null) => {
    setPointer(point);
    const holding = grip();
    if (point && holding && !holding.moved && Math.hypot(point.x - holding.from.x, point.y - holding.from.y) * zoom() > 4) setGrip({ ...holding, moved: true });
  };
  const ghost = createMemo(() => {
    const holding = grip();
    const at = pointer();
    if (!at) return null;
    if (holding) return holding.moving && !holding.moved ? null : { kind: holding.kind, color: holding.moving?.color ?? props.place.self.color, held: true, at };
    const kind = tool();
    return kind === "move" || kind === "play" || overChrome() ? null : { kind, color: props.place.self.color, held: false, at };
  });

  const mine = createMemo(() => [...new Set(room.others().filter((present) => present.agent && present.name === props.place.self.name).map((present) => present.agent!))]);
  // you first, then whose columns stand next, then whoever is here without a row
  const everyone = createMemo((): ReadonlyArray<Person> => {
    const here = new Map(people().map((person) => [person.name, person]));
    const rowsOf = (key: string) => room.rows().filter((row) => whose()(row.by) === key).length;
    const listed: Person[] = [{ key: mineKey(), name: props.place.self.name, color: props.place.self.color, rows: rowsOf(mineKey()), agents: mine() }];
    for (const column of layout().columns) {
      if (column.drawer.key === mineKey()) continue;
      const present = here.get(column.drawer.name);
      here.delete(column.drawer.name);
      listed.push({ key: column.drawer.key, name: column.drawer.name, color: colorOf(column.drawer), rows: rowsOf(column.drawer.key), agents: present?.agents ?? [] });
    }
    for (const [name, person] of here) listed.push({ key: name, name, color: person.color, rows: 0, agents: person.agents });
    return listed;
  });

  return (
    <Board
      ref={held}
      class="canvas"
      data-tool={tool()}
      data-holding={grip()?.moved ? "" : undefined}
      aria-label={`Canvas ${props.place.name}`}
      tools={tools}
      bounds={shownBounds()}
      onViewportChange={(viewport) => setZoom(viewport.zoom)}
      onPointer={(point) => {
        follow(point);
        room.pointer(point);
      }}
    >
      <World>
        {/* a column out of view, by a focus or turned off, goes names and all; the rest stay where they stand */}
        <For each={layout().columns.filter((column) => !hidden().has(column.drawer.key))}>
          {(column) => (
            <header class="canvas-column-head" data-who={column.drawer.key} style={{ transform: `translate(${column.box.x}px, ${column.box.y}px)`, width: `${column.box.width}px`, height: `${COLUMN_HEAD}px`, "--who": colorOf(column.drawer), "--zoom": String(zoom()) }}>
              <h2 class="canvas-column-name">{column.drawer.name}</h2>
              <span class="canvas-column-count">{(() => {
                  const count = room.rows().filter((row) => whose()(row.by) === column.drawer.key).length;
                  return count === 1 ? "1 row" : `${count} rows`;
                })()}</span>
            </header>
          )}
        </For>
        <Show when={favoritesBand()}>
          {(band) => (
            <div class="canvas-favorites-band" style={{ transform: `translate(${band().x - 160}px, ${band().y - 96}px)`, width: `${band().width + 320}px`, height: `${band().height + 208}px`, "--zoom": String(zoom()) }}>
              <span class="canvas-favorites-band-name">Favorites</span>
            </div>
          )}
        </Show>
        <For each={rows()}>
          {(row) => (
            <Row
              row={row}
              who={whose()(row.by)}
              box={layout().rows.get(row.id)!}
              color={colorOf(layout().columns.find((column) => column.drawer.key === whose()(row.by))?.drawer ?? row.by)}
              sourceOf={sourceOf}
              favorite={favoriteIds().has(row.id)}
              mine={whose()(row.by) === mineKey()}
              onFavorite={(favorite) => room.putFavorite(mineKey(), favorite ? { row: row.id, by, at: new Date().toISOString() } : null)}
              final={final()?.row === row.id}
              mayFinal={mayFinal()}
              onFinal={(isFinal) => void setFinal(props.place.canvas, isFinal ? row.label : null)}
            />
          )}
        </For>
        {/* by id, so a redrawn frame keeps its iframes and fades from its last pass to the new one */}
        <For each={frames()} keyed={(frame) => frame.id}>
          {(frame) => <Frame who={(() => { const row = room.rows().find((each) => each.id === frame().row); return row ? whose()(row.by) : undefined; })()} frame={frame()} parts={room.parts()} box={layout().frames.get(frame().id)!} zoom={zoom()} measured={room.measureOf(frame().id)} onMeasure={(measure) => room.measure(frame().id, measure)} onIframe={(iframe) => iframes.set(frame().id, iframe)} playing={tool() === "play"} sourceOf={sourceOf} />}
        </For>
        <Stickers placed={placed()} zoom={zoom()} self={props.place.self.name} moving={grip()?.moved ? (grip()?.moving?.id ?? null) : null} onTake={room.takeSticker} onNote={write} />
        <Show when={ghost()}>{(shown) => <StickerGhost kind={shown().kind} color={shown().color} x={shown().at.x} y={shown().at.y} zoom={zoom()} held={shown().held} />}</Show>
        {/* in a focus, only your own: the others draw out of sight */}
        <Cursors others={focusing() ? room.others().filter((present) => present.name === props.place.self.name) : room.others()} zoom={zoom()} />
        {/* last: what you are writing is drawn over everything */}
        <Show when={writing()}>
          {(open) => (
            <>
              <Show when={!open().sticker}>
                <StickerGhost kind="comment" color={props.place.self.color} x={open().at.x} y={open().at.y} zoom={zoom()} held />
              </Show>
              <Note
                kind={open().sticker?.kind ?? "comment"}
                note={open().sticker?.note ?? ""}
                x={open().at.x}
                y={open().at.y}
                zoom={zoom()}
                placed={open().sticker !== undefined}
                onKeep={keepNote}
                onTake={() => {
                  const sticker = open().sticker;
                  setWriting(null);
                  if (sticker) room.takeSticker(sticker.id);
                }}
                onLeave={() => setWriting(null)}
              />
            </>
          )}
        </Show>
      </World>
      <div class="canvas-bar" data-no-pan>
        <h1 class="canvas-name">{props.place.name}</h1>
        <Show when={props.place.forTicket}>
          {(ticket) => (
            <a class="canvas-ticket" href={ticket().path} title="Its ticket">
              {ticket().title}
            </a>
          )}
        </Show>
        <Show when={props.place.whole}>
          {(whole) => (
            <a class="link canvas-whole" href={whole()}>
              Whole canvas
            </a>
          )}
        </Show>
        <People
          people={everyone()}
          toggles={layout().columns.length > 1 && !focusing()}
          shown={layout().columns.map((column) => column.drawer.key).filter((key) => !hidden().has(key))}
          onChange={(shown) => hide(new Set(layout().columns.map((column) => column.drawer.key).filter((key) => !shown.includes(key))))}
        />
        <Show when={!room.connected()}>
          <span class="badge badge-warning">offline</span>
        </Show>
        <div class="canvas-moments">
        <Show
          when={focusing()}
          fallback={
            <>
              <button type="button" class="btn btn-sm btn-ghost" title="Hides everyone else's columns for 10 min, on every page" onClick={() => room.setFocus(focusFor(undefined, by, new Date()))}>
                Focus mode
              </button>
              <Appear when={ended()} way="across">
                {() => <span class="badge badge-ghost canvas-focus-ended">Focus mode over · every column back</span>}
              </Appear>
            </>
          }
        >
          {(focus) => (
            <span class="canvas-focus">
              <span class="badge badge-primary badge-soft">{focusStatus(focus(), now())}</span>
              <button type="button" class="btn btn-xs btn-ghost" onClick={() => room.setFocus(null)}>
                End
              </button>
            </span>
          )}
        </Show>
        <Show when={layout().favoritesBand && !focusing()}>
          <ShowFavorites class="btn btn-sm btn-ghost">Favorites</ShowFavorites>
        </Show>
        </div>
        <div class="canvas-zoom">
          {/* one control: out, the zoom (pressed, back to 100%), in */}
          <div class="join">
            <ZoomOut class="btn btn-sm join-item" aria-label="Zoom out">−</ZoomOut>
            <ZoomReset class="btn btn-sm join-item canvas-zoom-level" aria-label="Zoom to 100%">{Math.round(zoom() * 100)}%</ZoomReset>
            <ZoomIn class="btn btn-sm join-item" aria-label="Zoom in">+</ZoomIn>
          </div>
          <Fit ref={fit} class="btn btn-sm">Fit</Fit>
        </div>
        <Corner />
      </div>
      <Tools tool={tool()} onTool={setTool} />
      <Show when={room.connected() && inView().rows.length === 0}>
        <p class="canvas-empty">{at ? `No ${at.row}${at.frame ? `/${at.frame}` : ""} here` : "Nothing here yet"}</p>
      </Show>
    </Board>
  );
}
