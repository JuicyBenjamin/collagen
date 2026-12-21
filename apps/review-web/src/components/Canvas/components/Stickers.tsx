import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Sticker, StickerKind } from "~/canvasData";

// The stickers people put on the canvas, each where it was put, in the
// colour of whoever put it. Your own you drag somewhere else; hovering one
// shows its buttons, to say why and to take it off (Delete does too). The
// others say whose they are and what they sit on.

export interface Placed {
  readonly sticker: Sticker;
  readonly x: number;
  readonly y: number;
  /** What it sits on, as the AI reads it. */
  readonly on: string;
  /** How many were put on the same spot before it: each sits one sticker to the left, at any zoom. */
  readonly nth: number;
}

const THUMB = "M2 21h3V10H2v11zm19.8-9.2c0-1.1-.9-2-2-2h-6.3l1-4.6v-.3c0-.4-.2-.8-.4-1.1L13 2.8 7.6 8.2c-.4.4-.6.9-.6 1.4V19c0 1.1.9 2 2 2h8.6c.8 0 1.5-.5 1.8-1.2l2.7-6.3c.1-.2.1-.5.1-.7v-1z";

const BUBBLE = "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z";

/** A thumb up, the same thumb turned down, or a speech bubble. A thumb's
 *  weight is in the hand, not the middle of its box, so each sits a unit
 *  toward the other to look level. */
export function StickerMark(props: { readonly kind: StickerKind; readonly size?: number }): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" width={props.size ?? 16} height={props.size ?? 16} aria-hidden="true" class="canvas-sticker-mark">
      <path d={props.kind === "comment" ? BUBBLE : THUMB} transform={props.kind === "upvote" ? "translate(0 -1)" : props.kind === "downvote" ? "translate(0 25) scale(1 -1)" : undefined} />
    </svg>
  );
}

const SAYS: Record<StickerKind, string> = { upvote: "upvoted", downvote: "downvoted", comment: "on" };

export function Stickers(props: {
  readonly placed: ReadonlyArray<Placed>;
  readonly zoom: number;
  readonly self: string;
  readonly moving: string | null;
  readonly onTake: (id: string) => void;
  /** Opens what a sticker says, to write it. */
  readonly onNote: (id: string) => void;
}): JSX.Element {
  return (
    <For each={props.placed}>
      {(placed) => {
        const said = () => `${placed.sticker.by.name} ${SAYS[placed.sticker.kind]} ${placed.on}`;
        const mine = () => placed.sticker.by.name === props.self;
        // the browser draws a title over whatever is under the pointer: a sticker that says something shows who in what it says
        const hint = (text: string) => (placed.sticker.note ? undefined : text);
        return (
          <Show when={props.moving !== placed.sticker.id}>
            <div class="canvas-sticker" data-kind={placed.sticker.kind} data-noted={placed.sticker.note ? "" : undefined} style={{ "--who": placed.sticker.color, transform: `translate(${placed.x}px, ${placed.y}px)` }}>
              <div class="canvas-sticker-face" style={{ scale: String(1 / props.zoom), "--nth": String(placed.nth) }}>
                <Show when={mine()} fallback={<span class="canvas-sticker-chip" title={hint(said())} aria-label={said()}><StickerMark kind={placed.sticker.kind} /></span>}>
                  <button
                    type="button"
                    class="canvas-sticker-chip"
                    data-sticker={placed.sticker.id}
                    title={hint(said())}
                    aria-label={said()}
                    aria-keyshortcuts="Delete"
                    onClick={() => props.onNote(placed.sticker.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Delete" || event.key === "Backspace") {
                        event.preventDefault();
                        props.onTake(placed.sticker.id);
                      }
                    }}
                  >
                    <StickerMark kind={placed.sticker.kind} />
                  </button>
                  <div class="canvas-sticker-actions" data-no-pan>
                    <Show when={placed.sticker.kind !== "comment"}>
                      <button type="button" data-note aria-label={placed.sticker.note ? "Edit reason" : "Add reason"} title={hint("Add reason")} onClick={() => props.onNote(placed.sticker.id)}>
                        <StickerMark kind="comment" size={12} />
                      </button>
                    </Show>
                    <button type="button" data-take aria-label="Remove" title={hint("Remove")} onClick={() => props.onTake(placed.sticker.id)}>
                      <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </div>
                </Show>
                <Show when={placed.sticker.note}>
                  {(note) => (
                    <div class="canvas-sticker-says" role="note">
                      <p class="canvas-sticker-says-who">
                        <span class="canvas-sticker-dot" aria-hidden="true" />
                        {placed.sticker.by.name}
                      </p>
                      <p>{note()}</p>
                    </div>
                  )}
                </Show>
              </div>
            </div>
          </Show>
        );
      }}
    </For>
  );
}

/** The sticker under the pointer while it is being put down or moved. */
export function StickerGhost(props: { readonly kind: StickerKind; readonly color: string; readonly x: number; readonly y: number; readonly zoom: number; readonly held: boolean }): JSX.Element {
  return (
    <div class="canvas-sticker canvas-sticker-ghost" data-kind={props.kind} data-held={props.held ? "" : undefined} style={{ "--who": props.color, transform: `translate(${props.x}px, ${props.y}px)` }}>
      <div class="canvas-sticker-face" style={{ scale: String(1 / props.zoom) }}>
        <span class="canvas-sticker-chip">
          <StickerMark kind={props.kind} />
        </span>
      </div>
    </div>
  );
}
