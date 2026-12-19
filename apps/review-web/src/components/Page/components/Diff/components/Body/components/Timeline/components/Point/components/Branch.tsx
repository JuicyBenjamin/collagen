import { Show } from "solid-js";
import { enter } from "~/fold";
import { Markdown } from "~/components/Markdown";
import { wordsOf } from "~/forPeople";

/** A reader's fork off a point: who, and the way it should have gone
 *  instead — said in the room, pending in the reader's review, or drafted by
 *  their AI. One that arrives while the timeline is open grows in. */
export function Branch(props: { by: string; comment: { readonly body: string; readonly detail?: string }; state: "said" | "pending" | "draft"; grows: boolean }) {
  return (
    <li class="point-fork" ref={(element) => props.grows && enter(element)}>
      <hr />
      <div class="timeline-middle">
        <svg class="point-mark road" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
          <path d="M6 3v12a6 6 0 0 0 6 6h6M18 21l-3-3M18 21l-3 3" />
        </svg>
      </div>
      <div class="timeline-end point-fork-body">
        <p class="who">
          {props.by}
          <Show when={props.state !== "said"}>
            <span class="badge badge-sm badge-ghost">{props.state === "pending" ? "In your review" : "Draft"}</span>
          </Show>
        </p>
        <Markdown text={wordsOf(props.comment).body} />
      </div>
    </li>
  );
}
