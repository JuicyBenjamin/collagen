import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import { createAgent, registerTools } from "@ui-sdk/solid/agent";
import { Corner } from "~/components/Corner";
import { layoutOf, partKey, type AgentDoing, type Box, type CanvasAuthor } from "~/canvasData";
import { canvasLines, draftPart, draftProposal, draftScreen, DRAW_HOW, findScreen, partSource, screenReadback, usesPart, type PartInput, type ProposalInput, type SetScreenInput } from "~/canvasDraw";
import { place } from "~/place";
import { board, type CanvasTools } from "./board";
import { Cursors } from "./components/Cursors";
import { Proposal } from "./components/Proposal";
import { Screen } from "./components/Screen";
import { joinCanvas } from "./room";
import "./canvas.css";

// A design canvas: proposals, each a flow of device screens left to right,
// everyone on it live. /room/<room>/canvas/<canvas>. People pan
// and zoom; AIs draw through collagen (propose-design), their cursors
// gliding to the screen they draw, or, when the canvas is open in a
// browser with an agent of its own, through the page: the board's actions,
// handed to that agent over WebMCP (snapshot, query, act). Each screen is
// HTML and CSS in a sandboxed page of its own. Loaded only on this page:
// Yjs stays off the rest.

type CanvasPlace = Extract<NonNullable<typeof place>, { readonly page: "canvas" }>;

/** This page's canvas; null on any other page. */
export const canvasPlace: CanvasPlace | null = place?.page === "canvas" ? place : null;

const { Root: Board, World, Fit, ZoomIn, ZoomOut } = createParts(board, {
  root: "div",
  world: "div",
  fit: "button",
  zoomIn: "button",
  zoomOut: "button",
});

/** Whoever runs in the browser the canvas is open in, drawing for its person. */
const BROWSER_AGENT = "Browser agent";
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
  const layout = createMemo(() => layoutOf(room.proposals(), room.screens()));
  // in the order the layout reads, so the page reads as it looks
  const proposals = createMemo(() => {
    const byId = new Map(room.proposals().map((proposal) => [proposal.id, proposal]));
    return [...layout().proposals.keys()].flatMap((id) => byId.get(id) ?? []);
  });
  const screens = createMemo(() => {
    const byId = new Map(room.screens().map((screen) => [screen.id, screen]));
    return [...layout().screens.keys()].flatMap((id) => byId.get(id) ?? []);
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
  const by: CanvasAuthor = { name: props.place.self.name, agent: BROWSER_AGENT };
  // the browser's agent works where everyone can see it: its cursor goes to what it reads or draws
  let done: ReturnType<typeof setTimeout> | undefined;
  // the word goes once the action is done; the cursor stays where it was
  const agentAt = (box: Box | undefined, doing: AgentDoing) => {
    clearTimeout(done);
    room.agentAt(BROWSER_AGENT, box ? { cursor: { x: box.x + box.width / 2, y: box.y }, looking: box, doing } : { doing });
    done = setTimeout(() => room.agentAt(BROWSER_AGENT, box ? { cursor: { x: box.x + box.width / 2, y: box.y } } : {}), AGENT_DRAWS_MS);
  };
  const tools: CanvasTools = {
    read: () => {
      agentAt(layout().bounds.width > 0 ? layout().bounds : undefined, "reading");
      return [`"${props.place.name}":`, ...(room.proposals().length > 0 ? canvasLines(room.proposals(), room.screens(), room.parts()) : ["nothing yet — proposeDesign draws a proposal"]), "", "To draw, call howToDraw once: how a screen is written, and the parts screens share."].join("\n");
    },
    howToDraw: () => DRAW_HOW.join("\n"),
    readScreen: (ref, design) => {
      const found = findScreen(ref, room.proposals(), room.screens());
      if (typeof found === "string") return `failed: ${found}`;
      agentAt(layout().screens.get(found.screen.id), "reading");
      return screenReadback(found.proposal, found.screen, room.parts(), room.measureOf(found.screen.id), design, "not measured yet: the page is still drawing it — ask again in a moment");
    },
    propose: (input) => {
      const drafted = draftProposal(input as ProposalInput, room.proposals(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const placed = layoutOf([...room.proposals(), drafted.proposal], [...room.screens(), ...drafted.screens]);
      agentAt(placed.proposals.get(drafted.proposal.id), "drawing");
      room.draw(drafted.proposal, drafted.screens);
      return `drew proposal ${drafted.proposal.label} "${drafted.proposal.title}": ${drafted.screens.map((screen) => screen.name).join(" → ")}. readScreen "${drafted.proposal.label}/${drafted.screens[0]!.name}" says how each came out, once the page has drawn it.`;
    },
    setScreen: (input) => {
      const drafted = draftScreen(input as SetScreenInput, room.proposals(), room.screens(), by, new Date());
      if (typeof drafted === "string") return `failed: ${drafted}`;
      const ref = `${drafted.proposal.label}/${drafted.screen.name}`;
      const changed = new Set([...drafted.moved, drafted.screen].map((screen) => screen.id));
      const placed = layoutOf(room.proposals(), [...room.screens().filter((screen) => !changed.has(screen.id)), ...drafted.moved, drafted.screen]);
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
    boxOf: (ref) => {
      const found = findScreen(ref, room.proposals(), room.screens());
      if (typeof found === "string") return found;
      const box = layout().screens.get(found.screen.id);
      if (!box) return `${ref} is not laid out yet`;
      agentAt(box, "looking");
      return box;
    },
  };
  const mine = createMemo(() => [...new Set(room.others().filter((present) => present.agent && present.name === props.place.self.name).map((present) => present.agent!))]);

  return (
    <Board ref={held} class="canvas" aria-label={`Canvas ${props.place.name}`} tools={tools} bounds={layout().bounds} onViewportChange={(viewport) => setZoom(viewport.zoom)} onPointer={room.pointer}>
      <World>
        <For each={proposals()}>{(proposal) => <Proposal proposal={proposal} box={layout().proposals.get(proposal.id)!} />}</For>
        <For each={screens()}>
          {(screen) => <Screen screen={screen} parts={room.parts()} box={layout().screens.get(screen.id)!} zoom={zoom()} measured={room.measureOf(screen.id)} onMeasure={(measure) => room.measure(screen.id, measure)} />}
        </For>
        <Cursors others={room.others()} zoom={zoom()} />
      </World>
      <div class="canvas-bar" data-no-pan>
        <h1 class="canvas-name">{props.place.name}</h1>
        <ul class="canvas-people" aria-label="Here">
          <li style={{ "--who": props.place.self.color }}>
            {props.place.self.name}
            <For each={mine()}>{(agent) => <span class="canvas-agent">{agent}</span>}</For>
          </li>
          <For each={people()}>
            {(person) => (
              <li style={{ "--who": person.color }}>
                {person.name}
                <For each={person.agents}>{(agent) => <span class="canvas-agent">{agent}</span>}</For>
              </li>
            )}
          </For>
        </ul>
        <Show when={!room.connected()}>
          <span class="badge badge-warning">offline</span>
        </Show>
        <div class="canvas-zoom">
          <ZoomOut class="btn btn-sm btn-ghost" aria-label="Zoom out">−</ZoomOut>
          <span class="canvas-zoom-level">{Math.round(zoom() * 100)}%</span>
          <ZoomIn class="btn btn-sm btn-ghost" aria-label="Zoom in">+</ZoomIn>
          <Fit ref={fit} class="btn btn-sm">Fit</Fit>
        </div>
        <Corner />
      </div>
      <Show when={room.connected() && room.proposals().length === 0}>
        <p class="canvas-empty">Nothing here yet</p>
      </Show>
    </Board>
  );
}
