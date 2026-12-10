import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { createParts } from "@ui-sdk/solid/primitive";
import type { MovePoint } from "@ui-sdk/core";
import "@ui-sdk/core/web.css";
import { place } from "~/place";
import { board } from "./board";
import { Cursors } from "./components/Cursors";
import { Design } from "./components/Design";
import { joinCanvas } from "./room";
import "./canvas.css";

// A canvas: designs side by side on an endless surface, everyone on it live.
// /room/<room>/canvas/<canvas>. People pan, zoom and move designs; AIs put
// them there through collagen (add-to-canvas), their cursors gliding to
// where they work. Loaded only on this page: web.css and Yjs stay off the rest.

type CanvasPlace = Extract<NonNullable<typeof place>, { readonly page: "canvas" }>;

/** This page's canvas; null on any other page. */
export const canvasPlace: CanvasPlace | null = place?.page === "canvas" ? place : null;

const { Root: Board, World, Element: Item, Handle, Fit, ZoomIn, ZoomOut } = createParts(board, {
  root: "div",
  world: "div",
  element: "article",
  handle: "header",
  fit: "button",
  zoomIn: "button",
  zoomOut: "button",
});

export function CanvasApp(props: { readonly place: CanvasPlace }): JSX.Element {
  const room = joinCanvas(props.place.canvas, props.place.self);
  onCleanup(room.leave);
  document.title = `${props.place.name} — canvas`;
  const [zoom, setZoom] = createSignal(1);
  const positions = createMemo(() => Object.fromEntries(room.elements().map((element) => [element.id, { x: element.x, y: element.y }])));
  const moved = (next: Record<string, MovePoint>) => {
    const now = positions();
    for (const [id, point] of Object.entries(next)) if (now[id]?.x !== point.x || now[id]?.y !== point.y) room.move(id, point);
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
  const mine = createMemo(() => [...new Set(room.others().filter((present) => present.agent && present.name === props.place.self.name).map((present) => present.agent!))]);

  return (
    <Board class="canvas" aria-label={props.place.name} positions={positions()} onPositionsChange={moved} onViewportChange={(viewport) => setZoom(viewport.zoom)} onPointer={room.pointer}>
      <World>
        <For each={room.elements()}>
          {(element) => (
            <Item value={element.id} class="canvas-design card" style={{ width: `${element.width}px` }} aria-label={element.title}>
              <Handle value={element.id} class="canvas-design-head">
                <span class="canvas-design-title">{element.title}</span>
                <span class="canvas-design-by">{element.by.agent ? `${element.by.agent} · ${element.by.name}` : element.by.name}</span>
              </Handle>
              <div class="canvas-design-body">
                <Design node={element.tree} />
              </div>
            </Item>
          )}
        </For>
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
          <Fit class="btn btn-sm">Fit</Fit>
        </div>
      </div>
      <Show when={room.connected() && room.elements().length === 0}>
        <p class="canvas-empty">Nothing here yet</p>
      </Show>
    </Board>
  );
}
