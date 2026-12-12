import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Box, Proposal as ProposalData } from "~/canvasData";
import type { Source } from "./Screen";

// A proposal's place on the canvas: a panel its screens sit on, with its
// label in its maker's colour, title, what it tries and what it builds on
// above them, each of those in its own maker's colour. A star beside the
// label: on your own, it picks it; on others', it shows theirs.

export function Proposal(props: {
  readonly proposal: ProposalData;
  readonly box: Box;
  readonly color: string;
  readonly sourceOf: (label: string) => Source | undefined;
  /** It is its maker's pick. */
  readonly picked: boolean;
  /** It is the person's own. */
  readonly mine: boolean;
  readonly onPick: (picked: boolean) => void;
}): JSX.Element {
  return (
    <section class="canvas-proposal" aria-label={`${props.proposal.label}: ${props.proposal.title}`} style={{ transform: `translate(${props.box.x - 64}px, ${props.box.y - 48}px)`, width: `${props.box.width + 128}px`, height: `${props.box.height + 112}px`, "--who": props.color }}>
      <header class="canvas-proposal-head">
        <span class="canvas-proposal-label">{props.proposal.label}</span>
        <Show when={props.mine} fallback={<Show when={props.picked}><span class="canvas-proposal-star" data-picked title={`${props.proposal.by.name}'s pick`} aria-label={`${props.proposal.by.name}'s pick`}>★</span></Show>}>
          <button
            type="button"
            class="canvas-proposal-star"
            data-picked={props.picked ? "" : undefined}
            aria-pressed={props.picked ? "true" : "false"}
            aria-label={props.picked ? "Your pick" : "Pick"}
            title={props.picked ? "Your pick" : "Pick"}
            onClick={() => props.onPick(!props.picked)}
          >
            {props.picked ? "★" : "☆"}
          </button>
        </Show>
        <div class="canvas-proposal-text">
          <h2 class="canvas-proposal-title">{props.proposal.title}</h2>
          <Show when={props.proposal.note}>
            <p class="canvas-proposal-note">{props.proposal.note}</p>
          </Show>
        </div>
        <p class="canvas-proposal-by">
          <Show when={props.proposal.basedOn.length > 0}>
            <span class="canvas-proposal-on">
              on
              <For each={props.proposal.basedOn}>
                {(label) => (
                  <span class="canvas-proposal-source" style={{ "--who": props.sourceOf(label)?.color ?? "var(--color-base-content)" }} title={props.sourceOf(label) ? `${props.sourceOf(label)!.name}'s` : undefined}>
                    {label}
                  </span>
                )}
              </For>
            </span>
          </Show>
          <span>{props.proposal.by.agent ? `${props.proposal.by.agent} · ${props.proposal.by.name}` : props.proposal.by.name}</span>
        </p>
      </header>
    </section>
  );
}
