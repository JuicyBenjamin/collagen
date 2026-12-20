import { For, Show } from "solid-js";
import type { Visual, VisualPicture } from "~/data";

/** An example as it looks, with sample content: its location, its title,
 *  its items; an item may fail or be missing (the problem), or be added or
 *  removed (the solution). */
function Example(props: {
  example: VisualPicture;
  failingItems?: ReadonlyArray<number>;
  missingItems?: ReadonlyArray<string>;
}) {
  return (
    <div class="visual-picture-example">
      <span class="visual-example-mark">e.g.</span>
      <p class="visual-picture-location">{props.example.location}</p>
      <Show when={props.example.title}>
        {(title) => <p class="visual-example-title">{title()}</p>}
      </Show>
      <For each={props.example.items}>
        {(item, index) => (
          <p
            class={[
              "visual-picture-item",
              item.change ?? "",
              { failing: (props.failingItems ?? []).includes(index() + 1) },
            ]}
          >
            <span>{item.text}</span>
            <Show when={item.badge}>
              {(badge) => <span class="visual-example-badge">{badge()}</span>}
            </Show>
          </p>
        )}
      </For>
      <For each={props.missingItems ?? []}>
        {(text) => <p class="visual-picture-item missing">{text}</p>}
      </For>
    </div>
  );
}

/** Context, problem, solution: one place three times, each with its one
 *  sentence — as it was, what fails or is missing in it, and as it is now
 *  with what was added or removed marked. The problem's source is said
 *  under it. */
export function Story(props: { visual: Visual; source: string }) {
  return (
    <div class="visual-story">
      <section class="visual-story-part">
        <p class="visual-story-name">Context</p>
        <p class="visual-story-summary">{props.visual.context.summary}</p>
        <Example example={props.visual.context.example} />
      </section>
      <section class="visual-story-part">
        <p class="visual-story-name">Problem</p>
        <p class="visual-story-summary">{props.visual.problem.summary}</p>
        <Example
          example={props.visual.context.example}
          failingItems={props.visual.problem.failingItems}
          missingItems={props.visual.problem.missingItems}
        />
        <p class="visual-story-source">{props.source}</p>
      </section>
      <section class="visual-story-part">
        <p class="visual-story-name">Solution</p>
        <p class="visual-story-summary">{props.visual.solution.summary}</p>
        <Example example={props.visual.solution.example} />
      </section>
    </div>
  );
}
