import { Errored, For, Show } from "solid-js";
import type { Decision, Fork, Visual as VisualData, VisualPicture, VisualUse } from "~/data";
import { Call } from "./components/Call";
import { Key } from "./components/Key";
import { Picture } from "./components/Picture";
import { Ties } from "./components/Ties";

/** One use as a picture, slot by slot: what they see (a box), what they do
 *  (a pill), what they get (a rounded box), on one line from start to end;
 *  each way it goes wrong hangs dashed off the action it fails on. What a
 *  step gets is what the next one sees, drawn once. */
const pictureOf = (use: VisualUse): VisualPicture => {
  const nodes: Array<VisualPicture["nodes"][number]> = [];
  const links: Array<VisualPicture["links"][number]> = [];
  let last = "start";
  use.steps.forEach((step, at) => {
    const seen = at > 0 && step.see.label === use.steps[at - 1]!.get.label;
    if (!seen) {
      nodes.push({ id: `see${at}`, kind: "element", label: step.see.label });
      links.push({ from: last, to: `see${at}` });
      last = `see${at}`;
    }
    nodes.push({ id: `do${at}`, kind: "action", label: step.do.label }, { id: `get${at}`, kind: "state", label: step.get.label });
    links.push({ from: last, to: `do${at}` }, { from: `do${at}`, to: `get${at}` });
    last = `get${at}`;
  });
  links.push({ from: last, to: "end" });
  (use.fails ?? []).forEach((fail, at) => {
    nodes.push({ id: `fail${at}`, kind: "state", label: fail.shows });
    links.push({ from: `do${fail.on - 1}`, to: `fail${at}`, label: fail.when, fails: true });
  });
  return { nodes, links };
};

/** What the change does, as its author's AI answered collagen's questions:
 *  what someone can do now, the key, then each use as one picture and each
 *  call as what goes in and comes out, each a click from its code and its
 *  decision. */
export function Visual(props: { visual: VisualData; decisions: ReadonlyArray<Decision>; forks: ReadonlyArray<Fork> }) {
  // a use's decision or fork, by its title or what was chosen
  const tied = (id: string | undefined) => {
    const decision = props.decisions.find((each) => each.id === id);
    if (decision) return { id: decision.id, title: decision.title ?? decision.what };
    const fork = props.forks.find((each) => each.id === id);
    return fork ? { id: fork.id, title: fork.chose } : undefined;
  };
  const filesOf = (use: VisualUse) => [...use.steps.flatMap((step) => [step.see.at, step.do.at, step.get.at]), ...(use.fails ?? []).map((fail) => fail.at)];
  return (
    <div class="visual">
      <p class="visual-question">What can someone do now?</p>
      <p class="visual-achieves">{props.visual.does}</p>
      <Key visual={props.visual} />
      <For each={props.visual.uses ?? []}>
        {(use) => (
          <section class="visual-part">
            <header class="visual-part-head">
              <h3 class="visual-part-title">{use.title}</h3>
              <Ties code={filesOf(use)} decision={tied(use.decision)} />
            </header>
            <Picture picture={pictureOf(use)} />
          </section>
        )}
      </For>
      <For each={props.visual.calls ?? []}>
        {(call) => (
          <section class="visual-part">
            <header class="visual-part-head">
              <h3 class="visual-part-title">{call.name.label}</h3>
              <Ties code={[call.name.at]} decision={tied(call.decision)} />
            </header>
            <Call call={call} />
          </section>
        )}
      </For>
    </div>
  );
}

/** A Visual as it came, never a blank tab: one in a shape this build does
 *  not draw, or one that breaks while drawing, says so. */
function Checked(props: { visual: VisualData; decisions: ReadonlyArray<Decision>; forks: ReadonlyArray<Fork> }) {
  const drawable = () => typeof props.visual.does === "string" && (Array.isArray(props.visual.uses) || Array.isArray(props.visual.calls));
  return (
    <Show when={drawable()} fallback={<p class="visual-broken">This Visual is in a shape this page does not draw. Reload, or ask its author to send it again.</p>}>
      <Errored fallback={(error) => <p class="visual-broken">This Visual cannot be drawn: {(() => { const thrown = error(); return thrown instanceof Error ? thrown.message : String(thrown); })()}</p>}>
        <Visual visual={props.visual} decisions={props.decisions} forks={props.forks} />
      </Errored>
    </Show>
  );
}

Visual.Checked = Checked;
