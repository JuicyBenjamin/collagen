import { For, Show } from "solid-js";
import type { Visual, VisualPlace } from "~/data";

/** A place as it looks, with sample content: where it is, its title, its
 *  rows; a row may fail or be missing (the problem), or be added or removed
 *  (the solution). */
function Place(props: {
  place: VisualPlace;
  fails?: ReadonlyArray<number>;
  missing?: ReadonlyArray<string>;
}) {
  return (
    <div class="visual-place">
      <span class="visual-example-mark">e.g.</span>
      <p class="visual-place-where">{props.place.where}</p>
      <Show when={props.place.title}>
        {(title) => <p class="visual-example-title">{title()}</p>}
      </Show>
      <For each={props.place.rows}>
        {(row, index) => (
          <p
            class={[
              "visual-place-row",
              row.change ?? "",
              { fails: (props.fails ?? []).includes(index() + 1) },
            ]}
          >
            <span>{row.text}</span>
            <Show when={row.tag}>{(tag) => <span class="visual-example-tag">{tag()}</span>}</Show>
          </p>
        )}
      </For>
      <For each={props.missing ?? []}>
        {(text) => <p class="visual-place-row missing">{text}</p>}
      </For>
    </div>
  );
}

/** Context, problem, solution: one place three times, each with its one
 *  sentence — as it was, what fails or is missing in it, and as it is now
 *  with what was added or removed marked. Where the problem comes from is
 *  said under it. */
export function Story(props: { visual: Visual; from: string }) {
  return (
    <div class="visual-story">
      <section class="visual-story-part">
        <p class="visual-story-name">Context</p>
        <p class="visual-story-says">{props.visual.context.says}</p>
        <Place place={props.visual.context.place} />
      </section>
      <section class="visual-story-part">
        <p class="visual-story-name">Problem</p>
        <p class="visual-story-says">{props.visual.problem.says}</p>
        <Place
          place={props.visual.context.place}
          fails={props.visual.problem.fails}
          missing={props.visual.problem.missing}
        />
        <p class="visual-story-from">{props.from}</p>
      </section>
      <section class="visual-story-part">
        <p class="visual-story-name">Solution</p>
        <p class="visual-story-says">{props.visual.solution.says}</p>
        <Place place={props.visual.solution.place} />
      </section>
    </div>
  );
}
