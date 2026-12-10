import { Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Box, Proposal as ProposalData } from "~/canvasData";

// A proposal's place on the canvas: a panel its screens sit on, with its
// label, title, what it tries and what it builds on above them.

export function Proposal(props: { readonly proposal: ProposalData; readonly box: Box }): JSX.Element {
  return (
    <section class="canvas-proposal" aria-label={`${props.proposal.label}: ${props.proposal.title}`} style={{ transform: `translate(${props.box.x - 64}px, ${props.box.y - 48}px)`, width: `${props.box.width + 128}px`, height: `${props.box.height + 112}px` }}>
      <header class="canvas-proposal-head">
        <span class="canvas-proposal-label">{props.proposal.label}</span>
        <div class="canvas-proposal-text">
          <h2 class="canvas-proposal-title">{props.proposal.title}</h2>
          <Show when={props.proposal.note}>
            <p class="canvas-proposal-note">{props.proposal.note}</p>
          </Show>
        </div>
        <p class="canvas-proposal-by">
          <Show when={props.proposal.basedOn.length > 0}>
            <span>on {props.proposal.basedOn.join(" + ")}</span>
          </Show>
          <span>{props.proposal.by.agent ? `${props.proposal.by.agent} · ${props.proposal.by.name}` : props.proposal.by.name}</span>
        </p>
      </header>
    </section>
  );
}
