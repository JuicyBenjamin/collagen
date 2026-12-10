import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Sticker, StickerKind } from "~/canvasData";

// The stickers people put on the canvas, each where it was put, in the
// colour of whoever put it. One of your own comes off when pressed; the
// others say whose they are and what they sit on.

export interface Placed {
  readonly sticker: Sticker;
  readonly x: number;
  readonly y: number;
  /** What it sits on, as the AI reads it. */
  readonly on: string;
}

export function StickerMark(props: { readonly kind: StickerKind }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" class="canvas-sticker-mark" style={props.kind === "dislike" ? { transform: "rotate(180deg)" } : undefined}>
      <path d="M2 21h3V10H2v11zm19.8-9.2c0-1.1-.9-2-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13 2.8 7.6 8.2c-.4.4-.6.9-.6 1.4V19c0 1.1.9 2 2 2h8.6c.8 0 1.5-.5 1.8-1.2l2.7-6.3c.1-.2.1-.5.1-.7v-1z" />
    </svg>
  );
}

export function Stickers(props: { readonly placed: ReadonlyArray<Placed>; readonly zoom: number; readonly self: string; readonly onTake: (id: string) => void }): JSX.Element {
  return (
    <For each={props.placed}>
      {(placed) => {
        const said = () => `${placed.sticker.by.name} ${placed.sticker.kind === "like" ? "likes" : "doesn't like"} ${placed.on}`;
        const mine = () => placed.sticker.by.name === props.self;
        return (
          <div class="canvas-sticker" data-kind={placed.sticker.kind} style={{ "--who": placed.sticker.color, transform: `translate(${placed.x}px, ${placed.y}px)` }}>
            <div class="canvas-sticker-face" style={{ scale: String(1 / props.zoom) }}>
              <Show when={mine()} fallback={<span title={said()} aria-label={said()}><StickerMark kind={placed.sticker.kind} /></span>}>
                <button type="button" title={`${said()} · take off`} aria-label={`Take off: ${said()}`} onClick={() => props.onTake(placed.sticker.id)}>
                  <StickerMark kind={placed.sticker.kind} />
                </button>
              </Show>
            </div>
          </div>
        );
      }}
    </For>
  );
}
