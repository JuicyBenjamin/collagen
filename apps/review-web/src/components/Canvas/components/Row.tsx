import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Toggle } from "@ui-sdk/solid/toggle";
import type { Box, Row as RowData } from "~/canvasData";
import type { Source } from "./Frame";

// A row's place on the canvas: a panel its frames sit on, with its label in
// its maker's colour, title, what it tries and what it builds on above them,
// each of those in its own maker's colour. A star beside the label: on your
// own, it makes it your favorite; on others', it shows theirs. The final row
// is marked Final; whoever the canvas's ticket is assigned to sets it here.

export function Row(props: {
  /** whose column it stands in: what focus mode hides or brings back */
  who?: string;
  readonly row: RowData;
  readonly box: Box;
  readonly color: string;
  readonly sourceOf: (label: string) => Source | undefined;
  /** It is its maker's favorite. */
  readonly favorite: boolean;
  /** It is the person's own. */
  readonly mine: boolean;
  readonly onFavorite: (favorite: boolean) => void;
  /** It is the one that gets built. */
  readonly final: boolean;
  /** The person may set the final row. */
  readonly mayFinal: boolean;
  readonly onFinal: (final: boolean) => void;
}): JSX.Element {
  return (
    <section class="canvas-row" data-who={props.who} aria-label={`${props.row.label}: ${props.row.title}`} data-final={props.final ? "" : undefined} style={{ transform: `translate(${props.box.x - 64}px, ${props.box.y - 48}px)`, width: `${props.box.width + 128}px`, height: `${props.box.height + 112}px`, "--who": props.color }}>
      <header class="canvas-row-head">
        <span class="canvas-row-label">{props.row.label}</span>
        <Show when={props.mine} fallback={<Show when={props.favorite}><span class="canvas-row-star" data-favorite title={`${props.row.by.name}'s favorite`} aria-label={`${props.row.by.name}'s favorite`}>★</span></Show>}>
          <button
            type="button"
            class="canvas-row-star"
            data-favorite={props.favorite ? "" : undefined}
            aria-pressed={props.favorite ? "true" : "false"}
            aria-label={props.favorite ? "Favorited" : "Favorite"}
            title={props.favorite ? "Favorited" : "Favorite"}
            onClick={() => props.onFavorite(!props.favorite)}
          >
            {props.favorite ? "★" : "☆"}
          </button>
        </Show>
        <Show when={props.mayFinal} fallback={<Show when={props.final}><span class="badge badge-success canvas-row-final">Final</span></Show>}>
          <Toggle class="btn btn-sm canvas-row-final" pressed={props.final} onPressedChange={(pressed) => props.onFinal(pressed)}>
            Final
          </Toggle>
        </Show>
        <div class="canvas-row-text">
          <h2 class="canvas-row-title">{props.row.title}</h2>
          <Show when={props.row.note}>
            <p class="canvas-row-note">{props.row.note}</p>
          </Show>
        </div>
        <p class="canvas-row-by">
          <Show when={props.row.basedOn.length > 0}>
            <span class="canvas-row-on">
              on
              <For each={props.row.basedOn}>
                {(label) => (
                  <span class="canvas-row-source" style={{ "--who": props.sourceOf(label)?.color ?? "var(--color-base-content)" }} title={props.sourceOf(label) ? `${props.sourceOf(label)!.name}'s` : undefined}>
                    {label}
                  </span>
                )}
              </For>
            </span>
          </Show>
          <span>{props.row.by.agent ? `${props.row.by.agent} · ${props.row.by.name}` : props.row.by.name}</span>
        </p>
      </header>
    </section>
  );
}
