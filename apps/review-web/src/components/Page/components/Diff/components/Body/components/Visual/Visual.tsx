import { For, Show } from "solid-js";
import type { Decision, Fork, Visual as VisualData } from "~/data";
import { Contract } from "./components/Contract";
import { Flow } from "./components/Flow";
import { Screen } from "./components/Screen";
import { Ties } from "./components/Ties";

/** What the change does, as its author drew it: what it achieves in a line,
 *  then each part as the picture that fits it, all on one page, each part
 *  a click from its code and its decision. */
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
      <For each={props.visual.parts}>
        {(part) => (
          <section class="visual-part">
            <header class="visual-part-head">
              <h3 class="visual-part-title">{part.title}</h3>
              <Ties code={part.code ?? []} decision={tied(part.decision)} />
            </header>
            {part.kind === "screen" ? <Screen screen={part} /> : part.kind === "flow" ? <Flow flow={part} /> : <Contract contract={part} />}
            <Show when={part.before}>{(before) => <p class="visual-before"><span>Before</span> {before()}</p>}</Show>
          </section>
        )}
      </For>
    </div>
  );
}
