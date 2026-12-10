import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import "@ui-sdk/core/web.css";
import { layoutOf } from "~/canvasData";
import { place } from "~/place";
import { board } from "./board";
import { Cursors } from "./components/Cursors";
import { Proposal } from "./components/Proposal";
import { Screen } from "./components/Screen";
import { joinCanvas } from "./room";
import "./canvas.css";

// A design canvas: proposals in rounds, each a flow of device screens left
// to right, everyone on it live. /room/<room>/canvas/<canvas>. People pan
// and zoom; AIs draw through collagen (propose-design), their cursors
// gliding to the screen they draw. Loaded only on this page: web.css and
// Yjs stay off the rest.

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

export function CanvasApp(props: { readonly place: CanvasPlace }): JSX.Element {
  const room = joinCanvas(props.place.canvas, props.place.self);
  onCleanup(room.leave);
  document.title = `${props.place.name} — canvas`;
  const [zoom, setZoom] = createSignal(0.25);
  const layout = createMemo(() => layoutOf(room.proposals(), room.screens()));
  const rounds = createMemo(() => layout().rounds);
  const proposals = createMemo(() => room.proposals().filter((proposal) => layout().proposals.has(proposal.id)));
  const screens = createMemo(() => room.screens().filter((screen) => layout().screens.has(screen.id)));
  // the whole canvas in view once it first has something on it
  let fit: HTMLButtonElement | undefined;
  let fitted = false;
  createEffect(
    () => layout().bounds.width > 0,
    (drawn) => {
      if (!drawn || fitted) return;
      fitted = true;
      requestAnimationFrame(() => fit?.click());
    },
  );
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
  const mine = createMemo(() => [...new Set(room.others().filter((present) => present.agent && present.name === props.place.self.name).map((present) => present.agent!))]);

  return (
    <Board class="canvas" aria-label={props.place.name} bounds={layout().bounds} onViewportChange={(viewport) => setZoom(viewport.zoom)} onPointer={room.pointer}>
      <World>
        <For each={rounds()}>
          {(round) => (
            <h2 class="canvas-round" style={{ transform: `translate(${round.box.x - 64}px, ${round.box.y}px)` }}>
              Round {round.round}
            </h2>
          )}
        </For>
        <For each={proposals()}>{(proposal) => <Proposal proposal={proposal} box={layout().proposals.get(proposal.id)!} />}</For>
        <For each={screens()}>{(screen) => <Screen screen={screen} box={layout().screens.get(screen.id)!} />}</For>
        <Cursors others={room.others()} zoom={zoom()} />
      </World>
      <div class="canvas-bar">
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
      </div>
      <Show when={room.connected() && room.proposals().length === 0}>
        <p class="canvas-empty">Nothing here yet</p>
      </Show>
    </Board>
  );
}
