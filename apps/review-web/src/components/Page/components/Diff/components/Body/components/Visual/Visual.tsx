import { For, Show } from "solid-js";
import type { Decision, Fork, Visual as VisualData } from "~/data";
import { Key } from "./components/Key";
import { Picture } from "./components/Picture";
import { Ties } from "./components/Ties";

/** What the change does, as its author drew it: what it achieves in a line,
 *  the key to the notation, then each part as one picture, all on one page,
 *  each part a click from its code and its decision. */
export function Visual(props: { visual: VisualData; decisions: ReadonlyArray<Decision>; forks: ReadonlyArray<Fork> }) {
  // a part's decision or fork, by its title or what was chosen
  const tied = (id: string | undefined) => {
    const decision = props.decisions.find((each) => each.id === id);
    if (decision) return { id: decision.id, title: decision.title ?? decision.what };
    const fork = props.forks.find((each) => each.id === id);
    return fork ? { id: fork.id, title: fork.chose } : undefined;
  };
  return (
    <div class="visual">
      <p class="visual-achieves">{props.visual.achieves}</p>
      <Key visual={props.visual} />
      <For each={props.visual.parts}>
        {(part) => (
          <section class="visual-part">
            <header class="visual-part-head">
              <h3 class="visual-part-title">{part.title}</h3>
              <Ties code={part.code ?? []} decision={tied(part.decision)} />
            </header>
            <Picture part={part} />
            <Show when={part.before}>{(before) => <p class="visual-before"><span>Before</span> {before()}</p>}</Show>
          </section>
        )}
      </For>
    </div>
  );
}
