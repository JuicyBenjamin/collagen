import { createSignal, onSettled, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { NOTE_MAX, type StickerKind } from "~/canvasData";

// What a sticker says, written where it sits: a comment's text, or why
// something is upvoted or downvoted. Enter keeps it, Shift+Enter starts a new line,
// Esc leaves it as it was. A comment written empty comes off.

const PROMPT: Record<StickerKind, string> = { upvote: "Why upvote", downvote: "Why downvote", comment: "Comment" };

export function Note(props: {
  readonly kind: StickerKind;
  readonly note: string;
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
  /** A comment already on the canvas, which the note can take off. */
  readonly placed: boolean;
  readonly onKeep: (note: string) => void;
  readonly onTake: () => void;
  readonly onLeave: () => void;
}): JSX.Element {
  const [text, setText] = createSignal(props.note);
  let field: HTMLTextAreaElement | undefined;
  onSettled(() => {
    field?.focus();
    field?.select();
  });
  const keep = () => props.onKeep(text().trim());
  return (
    <div class="canvas-note" data-no-pan style={{ transform: `translate(${props.x}px, ${props.y}px)` }}>
      <form
        class="canvas-note-card"
        style={{ scale: String(1 / props.zoom) }}
        onSubmit={(event) => {
          event.preventDefault();
          keep();
        }}
      >
        <textarea
          ref={field}
          class="canvas-note-field"
          aria-label={PROMPT[props.kind]}
          placeholder={PROMPT[props.kind]}
          maxlength={NOTE_MAX}
          rows={3}
          value={text()}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              props.onLeave();
            } else if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              keep();
            }
          }}
        />
        <div class="canvas-note-actions">
          <Show when={props.placed && props.kind === "comment"}>
            <button type="button" class="btn btn-xs btn-ghost" onClick={() => props.onTake()}>
              Delete
            </button>
          </Show>
          <span class="canvas-note-grow" />
          <button type="button" class="btn btn-xs btn-ghost" onClick={() => props.onLeave()}>
            Cancel
          </button>
          <button type="submit" class="btn btn-xs btn-primary" disabled={props.kind === "comment" && !props.placed && text().trim() === ""}>
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
