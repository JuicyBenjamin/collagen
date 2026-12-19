import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { createAgent, registerTools } from "@ui-sdk/solid/agent";
import { Corner } from "~/components/Corner";
import { CANVAS_AGENT, COLUMN_HEAD, focusAt, layoutOf, picksShown, partKey, versionOf, whoseOf, type AgentDoing, type Box, type CanvasAuthor, type Drawer, type Sticker, type StickerKind } from "~/canvasData";
import { canvasLines, draftPick, draftPart, draftProposal, focusFor, seenBy, draftScreen, draftSticker, DRAW_HOW, findScreen, newestProposal, proposalDone, unheard, stickerDone, partSource, screenReadback, stickersAt, stickerWhere, usesPart, type PartInput, type ProposalInput, type SetScreenInput, type StickerInput } from "~/canvasDraw";
import { place } from "~/place";
import { board, type CanvasTools } from "./board";
import { Cursors } from "./components/Cursors";
import { Proposal } from "./components/Proposal";
import { Screen, type Source } from "./components/Screen";
import { People, type Person } from "./components/People";
import { StickerGhost, Stickers, type Placed } from "./components/Stickers";
import { Note } from "./components/Note";
import { Tools, type CanvasTool } from "./components/Tools";
import { elementUnder } from "~/canvasPage";
import { joinCanvas } from "./room";
import "./canvas.css";

// A design canvas: proposals, each a flow of device screens left to right,
// everyone on it live. /room/<room>/canvas/<canvas>. People pan
// and zoom; AIs draw through collagen (propose-design), their cursors
// gliding to the screen they draw, or, when the canvas is open in a
// browser with an agent of its own, through the page: the board's actions,
// handed to that agent over WebMCP (snapshot, query, act). Each screen is
// HTML and CSS in a sandboxed page of its own. Each person's proposals are
// a column of their own, named above it; anyone's can be hidden from view,
// on this page only, to work on one's own. Loaded only on this page: Yjs
// stays off the rest.

type CanvasPlace = Extract<NonNullable<typeof place>, { readonly page: "canvas" }>;

/** This page's canvas; null on any other page. */
export const canvasPlace: CanvasPlace | null = place?.page === "canvas" ? place : null;

const { Root: Board, World, Fit, ShowPicks, ZoomIn, ZoomOut, ZoomReset } = createParts(board, {
  root: "div",
  world: "div",
  fit: "button",
  showPicks: "button",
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
  const layout = createMemo(() => layoutOf(room.proposals(), room.screens(), picksShown(room.picks(), focusing(), now())));
  const whose = createMemo(() => whoseOf(room.proposals()));
  // each person's pick, shown on its star even while a focus keeps the row away
  const pickedIds = createMemo(() => new Set(layoutOf(room.proposals(), [], room.picks()).picks.values()));
  const by: CanvasAuthor = { name: props.place.self.name, agent: CANVAS_AGENT, key: props.place.self.key, color: props.place.self.color };
  const mineKey = () => whose()(by);
  // whose designs are out of view here, kept for this canvas in this browser
  const hiddenKey = `collagen.canvas.${props.place.canvas}.hidden`;
  const [turnedOff, setTurnedOff] = createSignal<ReadonlySet<string>>(new Set(JSON.parse(localStorage.getItem(hiddenKey) ?? "[]") as string[]));
  const hide = (keys: ReadonlySet<string>) => {
    setTurnedOff(keys);
    localStorage.setItem(hiddenKey, JSON.stringify([...keys]));
  };
  /** Out of view: what the person turned off, and while a focus goes on, everyone else's. */
  const hidden = createMemo((): ReadonlySet<string> => (focusing() ? new Set(layout().columns.map((column) => column.drawer.key).filter((key) => key !== mineKey())) : turnedOff()));
  // a focus starting or ending changes what is in view: the view follows
  createEffect(
    () => focusing() !== undefined,
    () => {
      requestAnimationFrame(() => fit?.click());
    },
  );
  const shownIds = createMemo(() => new Set(room.proposals().filter((proposal) => !hidden().has(whose()(proposal.by))).map((proposal) => proposal.id)));
  /** A person's colour: theirs as kept, or as their cursor has it, for what was drawn before colours were kept. */
  const colorOf = (drawer: Pick<Drawer, "name" | "color">) =>
    drawer.color ?? (drawer.name === props.place.self.name ? props.place.self.color : room.others().find((present) => present.name === drawer.name)?.color) ?? "var(--color-base-content)";
  const sourceOf = (label: string): Source | undefined => {
    const found = room.proposals().find((proposal) => proposal.label.toLowerCase() === label.toLowerCase());
    return found ? { label: found.label, name: found.by.name, color: colorOf(layout().columns.find((column) => column.drawer.key === whose()(found.by))?.drawer ?? found.by) } : undefined;
  };
  // in the order the layout reads, so the page reads as it looks
  const proposals = createMemo(() => {
    const byId = new Map(room.proposals().map((proposal) => [proposal.id, proposal]));
    return [...layout().proposals.keys()].flatMap((id) => (shownIds().has(id) ? (byId.get(id) ?? []) : []));
  });
  const screens = createMemo(() => {
    const byId = new Map(room.screens().map((screen) => [screen.id, screen]));
    return [...layout().screens.keys()].flatMap((id) => byId.get(id) ?? []).filter((screen) => shownIds().has(screen.proposal));
  });
  /** The picks' row under the picks in view only: one turned off takes its stretch of the row with it. */
  const picksRow = createMemo((): Box | undefined => {
    const row = layout().picksRow;
    if (!row) return undefined;
    const boxes = [...layout().picks].filter(([key]) => !hidden().has(key)).flatMap(([, id]) => layout().proposals.get(id) ?? []);
    if (boxes.length === 0) return undefined;
    const left = Math.min(...boxes.map((box) => box.x));
    return { ...row, x: left, width: Math.max(...boxes.map((box) => box.x + box.width)) - left };
  });
  // the proposal the address names (#<its id>), from a review's pick: the first fit brings it into view, not the whole canvas
  const [landing, setLanding] = createSignal(decodeURIComponent(location.hash.slice(1)));
  const landingBox = createMemo(() => (landing() === "" ? undefined : layout().proposals.get(landing())));
  /** What Fit brings into view: the proposal landed on, then the columns showing. */
  const shownBounds = createMemo((): Box => {
    const landed = landingBox();
    // its panel, as Proposal draws it around its box
    if (landed) return { x: landed.x - 64, y: landed.y - 48, width: landed.width + 128, height: landed.height + 112 };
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
    // landed on a proposal: the view stays there, and Fit shows the whole canvas again
    if (landingBox()) {
      moved = true;
      setLanding("");
    }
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
  const pickDone = (pick: ReturnType<typeof draftPick>) => {
    if (pick === null) return "took back your person's pick";
    if (typeof pick === "string") return pick;
    const label = room.proposals().find((proposal) => proposal.id === pick.proposal)?.label;
    const others = room.proposals().filter((proposal) => [...layout().picks.values()].includes(proposal.id) && proposal.id !== pick.proposal);
    return `${label} is your person's pick${others.length > 0 ? `, on one row with ${others.map((proposal) => `${proposal.label} (${proposal.by.name})`).join(", ")}` : ""}`;
  };
  const tools: CanvasTools = {
    read: (allStickers) => {
      const newestBox = allStickers ? undefined : layout().proposals.get(newestProposal(seenBy(room.proposals(), by, room.focus(), new Date()), by)?.id ?? "");
      agentAt(newestBox ?? (layout().bounds.width > 0 ? layout().bounds : undefined), "reading");
      return [`"${props.place.name}":`, ...(room.proposals().length > 0 ? canvasLines(room.proposals(), room.screens(), room.parts(), room.stickers(), by, { allStickers, picks: layout().picks, focus: room.focus(), now: new Date() }) : ["nothing yet — proposeDesign draws a proposal"]), "", "To draw, call howToDraw once: how a screen is written, and the parts screens share."].join("\n");
    },
    howToDraw: () => DRAW_HOW.join("\n"),
    readScreen: (ref, design) => {
      const found = findScreen(ref, seenBy(room.proposals(), by, room.focus(), new Date()), room.screens());
      if (typeof found === "string") return `failed: ${found}`;
      agentAt(layout().screens.get(found.screen.id), "reading");
      return screenReadback(found.proposal, found.screen, room.parts(), room.measureOf(found.screen.id), design, "not measured yet: the page is still drawing it — ask again in a moment");
    },
    propose: (input) => {
      const drafted = draftProposal(input as ProposalInput, room.proposals(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const placed = layoutOf([...room.proposals(), drafted.proposal], [...room.screens(), ...drafted.screens], picksShown(room.picks(), room.focus(), new Date()));
      agentAt(placed.proposals.get(drafted.proposal.id), "drawing");
      room.draw(drafted.proposal, drafted.screens);
      const done = `${proposalDone(drafted.proposal, drafted.screens)}.${unheard(drafted.proposal, room.proposals(), room.stickers(), props.place.self.name)}`;
      return drafted.screens.some((screen) => screen.stage === "outline") ? done : `${done} readScreen "${drafted.proposal.label}/${drafted.screens[0]!.name}" says how each came out, once the page has drawn it.`;
    },
    setScreen: (input) => {
      const drafted = draftScreen(input as SetScreenInput, room.proposals(), room.screens(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const ref = `${drafted.proposal.label}/${drafted.screen.name}`;
      const changed = new Set([...drafted.moved, drafted.screen].map((screen) => screen.id));
      const placed = layoutOf(room.proposals(), [...room.screens().filter((screen) => !changed.has(screen.id)), ...drafted.moved, drafted.screen], picksShown(room.picks(), room.focus(), new Date()));
      agentAt(placed.screens.get(drafted.screen.id), "drawing");
      room.draw(null, [...drafted.moved, drafted.screen]);
      return `${drafted.redrawn ? "redrew" : "added"} ${ref}. readScreen "${ref}" says how it came out, once the page has drawn it.`;
    },
    setPart: (input) => {
      const drafted = draftPart(input as PartInput, room.parts(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const name = partKey(drafted.part.name);
      const after = [...room.parts().filter((part) => partKey(part.name) !== name), drafted.part];
      const using = room.screens().filter((screen) => usesPart(screen.html, name, after));
      agentAt(layout().bounds.width > 0 ? layout().bounds : undefined, "drawing");
      room.putPart(drafted.part);
      const where = !drafted.part.html ? `: its CSS reaches every screen${room.screens().length > 0 ? "; readScreen says how each came out, once the page has drawn it" : ""}` : using.length > 0 ? `, in ${using.length} screens: readScreen says how each came out, once the page has drawn it` : `: put it in a screen with <part name="${drafted.part.name}"></part>`;
      return `${drafted.changed ? "changed" : "wrote"} part ${drafted.part.name}${where}.`;
    },
    readPart: (name) => {
      const part = room.parts().find((each) => partKey(each.name) === partKey(String(name ?? "")));
      return part ? partSource(part, room.screens(), room.parts()) : `failed: no part "${name}" — the canvas has ${room.parts().map((each) => each.name).join(", ") || "none"}`;
    },
    placeSticker: (input) => {
      const drafted = draftSticker(input as StickerInput, { proposals: room.proposals(), screens: room.screens(), parts: room.parts(), stickers: room.stickers(), proposalBoxes: layout().proposals }, room.measureOf, by, props.place.self.color, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const placed = placedOf(drafted);
      if (placed) agentAt({ x: placed.x - 16, y: placed.y - 16, width: 32, height: 32 }, "looking");
      room.putSticker(drafted);
      return `${stickerDone(drafted)}: ${stickerWhere(drafted, room.proposals(), room.screens(), room.parts())}`;
    },
    removeSticker: (input) => {
      const mine = stickersAt(input as StickerInput, room.stickers(), room.proposals(), room.screens(), props.place.self.name);
      if (typeof mine === "string") return `failed: ${mine}`;
      for (const sticker of mine) room.takeSticker(sticker.id);
      return `took off ${mine.length === 1 ? "1 sticker" : `${mine.length} stickers`}`;
    },
    pick: (label) => {
      const drafted = draftPick(label, room.proposals(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      room.putPick(mineKey(), drafted);
      return pickDone(drafted);
    },
    focus: (minutes) => {
      if (minutes === null) {
        room.setFocus(null);
        return "ended the focus: everyone's designs show again";
      }
      const focus = focusFor(minutes, by, new Date());
      room.setFocus(focus);
      return `focus until ${focus.until}: each person sees only their own designs till then`;
    },
    picksBox: () => layout().picksRow ?? "no picks yet — pickDesign picks one of your person's own",
    boxOf: (ref) => {
      const found = findScreen(ref, room.proposals(), room.screens());
      if (typeof found === "string") return found;
      const box = layout().screens.get(found.screen.id);
      if (!box) return `${ref} is not laid out yet`;
      agentAt(box, "looking");
      // an agent showing a screen moves the view as a person would: the fit on load leaves it be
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
  const frames = new Map<string, HTMLIFrameElement>();
  const inside = (point: { readonly x: number; readonly y: number }, box: Box) => point.x >= box.x && point.x <= box.x + box.width && point.y >= box.y && point.y <= box.y + box.height;
  /** A proposal's panel, as Proposal draws it around its box. */
  const panelOf = (box: Box): Box => ({ x: box.x - 64, y: box.y - 48, width: box.width + 128, height: box.height + 112 });
  /** Puts a sticker where the point is, or moves one there; nothing when the point is on no proposal. */
  const stickAt = (point: { readonly x: number; readonly y: number }, kind: StickerKind, moving?: Sticker, note?: string) => {
    const base = moving
      ? { id: moving.id, kind: moving.kind, ...(moving.note ? { note: moving.note } : {}), by: moving.by, color: moving.color, at: moving.at }
      : { id: crypto.randomUUID(), kind, ...(note ? { note } : {}), by: { name: props.place.self.name, key: props.place.self.key }, color: props.place.self.color, at: new Date().toISOString() };
    const screen = screens().find((each) => {
      const box = layout().screens.get(each.id);
      return box && inside(point, box);
    });
    const screenBox = screen && layout().screens.get(screen.id);
    if (screen && screenBox) {
      const document = frames.get(screen.id)?.contentDocument;
      const element = document?.body ? elementUnder(document, point.x - screenBox.x, point.y - screenBox.y) : null;
      return room.putSticker({ ...base, proposal: screen.proposal, screen: screen.id, version: versionOf(screen, room.parts()), ...(element ? { element } : {}), x: point.x - screenBox.x, y: point.y - screenBox.y });
    }
    const proposal = proposals().find((each) => {
      const box = layout().proposals.get(each.id);
      return box && inside(point, panelOf(box));
    });
    const proposalBox = proposal && layout().proposals.get(proposal.id);
    if (proposal && proposalBox) room.putSticker({ ...base, proposal: proposal.id, x: point.x - proposalBox.x, y: point.y - proposalBox.y });
  };
  const placedOf = (sticker: Sticker, nth = 0): Placed | null => {
    const origin = sticker.screen === undefined ? layout().proposals.get(sticker.proposal) : layout().screens.get(sticker.screen);
    const on = stickerWhere(sticker, room.proposals(), room.screens(), room.parts());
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
      .filter((sticker) => shownIds().has(sticker.proposal))
      .sort((left, other) => left.at.localeCompare(other.at))
      .flatMap((sticker) => {
        const spot = `${sticker.proposal}/${sticker.screen ?? ""}/${Math.round(sticker.x)}/${Math.round(sticker.y)}`;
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
  // you first, then whose columns stand next, then whoever is here without a design
  const everyone = createMemo((): ReadonlyArray<Person> => {
    const here = new Map(people().map((person) => [person.name, person]));
    const designs = (key: string) => room.proposals().filter((proposal) => whose()(proposal.by) === key).length;
    const listed: Person[] = [{ key: mineKey(), name: props.place.self.name, color: props.place.self.color, designs: designs(mineKey()), agents: mine() }];
    for (const column of layout().columns) {
      if (column.drawer.key === mineKey()) continue;
      const present = here.get(column.drawer.name);
      here.delete(column.drawer.name);
      listed.push({ key: column.drawer.key, name: column.drawer.name, color: colorOf(column.drawer), designs: designs(column.drawer.key), agents: present?.agents ?? [] });
    }
    for (const [name, person] of here) listed.push({ key: name, name, color: person.color, designs: 0, agents: person.agents });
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
            <header class="canvas-column-head" style={{ transform: `translate(${column.box.x}px, ${column.box.y}px)`, width: `${column.box.width}px`, height: `${COLUMN_HEAD}px`, "--who": colorOf(column.drawer), "--zoom": String(zoom()) }}>
              <h2 class="canvas-column-name">{column.drawer.name}</h2>
              <span class="canvas-column-count">{(() => {
                  const count = room.proposals().filter((proposal) => whose()(proposal.by) === column.drawer.key).length;
                  return count === 1 ? "1 design" : `${count} designs`;
                })()}</span>
            </header>
          )}
        </For>
        <Show when={picksRow()}>
          {(row) => (
            <div class="canvas-picks-row" style={{ transform: `translate(${row().x - 160}px, ${row().y - 96}px)`, width: `${row().width + 320}px`, height: `${row().height + 208}px`, "--zoom": String(zoom()) }}>
              <span class="canvas-picks-row-name">Picks</span>
            </div>
          )}
        </Show>
        <For each={proposals()}>
          {(proposal) => (
            <Proposal
              proposal={proposal}
              box={layout().proposals.get(proposal.id)!}
              color={colorOf(layout().columns.find((column) => column.drawer.key === whose()(proposal.by))?.drawer ?? proposal.by)}
              sourceOf={sourceOf}
              picked={pickedIds().has(proposal.id)}
              mine={whose()(proposal.by) === mineKey()}
              onPick={(picked) => room.putPick(mineKey(), picked ? { proposal: proposal.id, by, at: new Date().toISOString() } : null)}
            />
          )}
        </For>
        {/* by id, so a redrawn screen keeps its frames and fades from its last pass to the new one */}
        <For each={screens()} keyed={(screen) => screen.id}>
          {(screen) => <Screen screen={screen()} parts={room.parts()} box={layout().screens.get(screen().id)!} zoom={zoom()} measured={room.measureOf(screen().id)} onMeasure={(measure) => room.measure(screen().id, measure)} onFrame={(frame) => frames.set(screen().id, frame)} playing={tool() === "play"} sourceOf={sourceOf} />}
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
        <Show when={props.place.designs}>
          {(ticket) => (
            <a class="canvas-ticket" href={ticket().path} title="Its ticket">
              {ticket().title}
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
            <button type="button" class="btn btn-sm btn-ghost" title="Everyone sees only their own designs for 10 minutes" onClick={() => room.setFocus(focusFor(undefined, by, new Date()))}>
              Focus
            </button>
          }
        >
          {(focus) => {
            const left = () => Math.max(0, Math.ceil((Date.parse(focus().until) - now().getTime()) / 1000));
            return (
              <span class="canvas-focus" title={`Started by ${focus().by}`}>
                <span class="badge badge-primary badge-soft">
                  Focus {Math.floor(left() / 60)}:{String(left() % 60).padStart(2, "0")}
                </span>
                <button type="button" class="btn btn-xs btn-ghost" onClick={() => room.setFocus(null)}>
                  End
                </button>
              </span>
            );
          }}
        </Show>
        <Show when={layout().picksRow && !focusing()}>
          <ShowPicks class="btn btn-sm btn-ghost">Picks</ShowPicks>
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
      <Show when={room.connected() && room.proposals().length === 0}>
        <p class="canvas-empty">Nothing here yet</p>
      </Show>
    </Board>
  );
}
