import { Errored, For, Show } from "solid-js";
import type {
  Decision,
  Fork,
  Visual as VisualData,
  VisualNode,
  VisualPicture,
  VisualSpot,
  VisualUse,
  YourReview,
} from "~/data";
import { Approach } from "./components/Approach";
import { Call } from "./components/Call";
import { Story } from "./components/Story";
import { Key } from "./components/Key";
import { Picture } from "./components/Picture";
import { Change } from "./components/Change";
import { Part } from "./components/Part";
import { Shape } from "./components/Shape";
import { Absent } from "./components/Absent";
import { Thing } from "./components/Thing";

/** One use as a picture, slot by slot: what they see (a box), what they do
 *  (a pill), what they get (a rounded box), on one line from start to end;
 *  each way it goes wrong hangs dashed off the action it fails on. What a
 *  step gets is what the next one sees, drawn once. */
const pictureOf = (use: VisualUse): VisualPicture => {
  const nodes: Array<{ -readonly [key in keyof VisualNode]: VisualNode[key] }> = [];
  const links: Array<VisualPicture["links"][number]> = [];
  // where each step's action is: its own pill, or a button inside the scene it acts on
  const actions: Array<string> = [];
  let last = "start";
  use.steps.forEach((step, at) => {
    // what a step leads to is what the next one starts from, by its label
    const previous = use.steps[at - 1]?.result;
    const seen =
      previous !== undefined &&
      step.element.label !== undefined &&
      step.element.label === previous.label;
    if (!seen) {
      nodes.push({
        id: `see${at}`,
        kind: "element",
        is: step.element.is,
        label: step.element.label,
        example: step.element.example,
      });
      links.push({ from: last, to: `see${at}` });
      last = `see${at}`;
    }
    const scene = nodes.find((node) => node.id === last);
    if (scene?.example?.rows.some((row) => row.here === true)) {
      scene.button = step.action;
      actions.push(last);
    } else {
      nodes.push({
        id: `do${at}`,
        kind: "action",
        is: step.action.is,
        label: step.action.label,
      });
      links.push({ from: last, to: `do${at}` });
      actions.push(`do${at}`);
    }
    nodes.push({
      id: `get${at}`,
      kind: "state",
      is: step.result.is,
      label: step.result.label,
      example: step.result.example,
    });
    links.push({ from: actions[at]!, to: `get${at}` });
    last = `get${at}`;
  });
  links.push({ from: last, to: "end" });
  (use.fails ?? []).forEach((fail, at) => {
    nodes.push({ id: `fail${at}`, kind: "state", is: fail.shows });
    const from = actions[fail.on - 1];
    if (from !== undefined) links.push({ from, to: `fail${at}`, label: fail.when, fails: true });
  });
  return { nodes, links };
};

/** Something that happens by itself as a picture: when it happens, the
 *  code that does it (double sides, as a call), what a person notices. */
const runOf = (run: {
  readonly when: string;
  readonly does: VisualSpot;
  readonly shows: string;
}): VisualPicture => ({
  nodes: [
    { id: "when", kind: "event", is: run.when },
    { id: "does", kind: "function", is: run.does.is, label: run.does.label },
    { id: "shows", kind: "state", is: run.shows },
  ],
  links: [
    { from: "start", to: "when" },
    { from: "when", to: "does" },
    { from: "does", to: "shows" },
    { from: "shows", to: "end" },
  ],
});

/** What the change does, as its author's AI answered collagen's questions:
 *  what someone can do now, the key, then each part in its block's shape,
 *  each a click from its code and its decision; then each part no block
 *  holds, said in one line, with the block it needs to propose. */
export function Visual(props: {
  visual: VisualData;
  decisions: ReadonlyArray<Decision>;
  forks: ReadonlyArray<Fork>;
  /** the reader can take the review: Agree or Disagree with its approach */
  canTake: boolean;
  /** the reader's own take on the review, as the room has it */
  yours?: YourReview;
}) {
  const blocks = () => props.visual.solution;
  // a part's decision or fork, by its title or what was chosen
  const tied = (id: string | undefined) => {
    const decision = props.decisions.find((each) => each.id === id);
    if (decision) return { id: decision.id, title: decision.title ?? decision.what };
    const fork = props.forks.find((each) => each.id === id);
    return fork ? { id: fork.id, title: fork.chose } : undefined;
  };
  // where the problem comes from: the task's goal, or a decision on the review
  const from = () =>
    props.visual.problem.from === "goal"
      ? "From the task's goal"
      : `From the decision “${tied(props.visual.problem.from)?.title ?? props.visual.problem.from}”`;
  const filesOf = (use: VisualUse) => [
    ...use.steps.flatMap((step) => [step.element.at, step.action.at, step.result.at]),
    ...(use.fails ?? []).map((fail) => fail.at),
  ];
  return (
    <div class="visual">
      <Story visual={props.visual} from={from()} />
      <div class="visual-blocks">
        <Key visual={blocks()} />
        <For each={blocks().uses ?? []}>
          {(use) => (
            <Part title={use.title} code={filesOf(use)} decision={tied(use.decision)}>
              <p class="visual-where">{use.where}</p>
              <Picture picture={pictureOf(use)} />
            </Part>
          )}
        </For>
        <For each={blocks().runs ?? []}>
          {(run) => (
            <Part title={run.title} code={[run.does.at]} decision={tied(run.decision)}>
              <Picture picture={runOf(run)} />
            </Part>
          )}
        </For>
        <For each={blocks().rules ?? []}>
          {(rule) => (
            <Part title={rule.title} code={[rule.action.at]} decision={tied(rule.decision)}>
              <Change
                kind="action"
                thing={rule.action}
                across
                rows={[
                  { name: "Before", text: rule.before },
                  { name: "Now", text: rule.now },
                ]}
              />
            </Part>
          )}
        </For>
        <For each={blocks().shapes ?? []}>
          {(shape) => (
            <Part title={shape.title} code={[shape.name.at]} decision={tied(shape.decision)}>
              <Shape name={shape.name} before={shape.before} after={shape.after} old={shape.old} />
            </Part>
          )}
        </For>
        <For each={blocks().gone ?? []}>
          {(gone) => (
            <Part title={gone.title} code={[gone.was.at]} decision={tied(gone.decision)}>
              <Change
                kind="element"
                thing={gone.was}
                gone
                rows={[{ name: "Instead", text: gone.instead }]}
              />
            </Part>
          )}
        </For>
        <For each={blocks().same ?? []}>
          {(same) => (
            <Part
              title={same.title}
              code={same.same.map((spot) => spot.at)}
              decision={tied(same.decision)}
            >
              <ul class="visual-same">
                <For each={same.same}>
                  {(spot) => (
                    <li class="visual-node visual-static element">
                      <Thing is={spot.is} label={spot.label} />
                    </li>
                  )}
                </For>
              </ul>
            </Part>
          )}
        </For>
        <For each={blocks().calls ?? []}>
          {(call) => (
            <Part title={call.name.is} code={[call.name.at]} decision={tied(call.decision)}>
              <Call call={call} />
            </Part>
          )}
        </For>
      </div>
      <For each={blocks().missing ?? []}>
        {(miss) => (
          <p class="visual-missing">
            <span>Not shown</span> {miss.part}: {miss.why}.{" "}
            <Show when={miss.issue}>
              {(issue) => (
                <a class="link link-hover" href={issue()} target="_blank" rel="noreferrer">
                  Propose a way to show it
                </a>
              )}
            </Show>
          </p>
        )}
      </For>
      <Show when={props.canTake}>
        <Approach yours={props.yours} />
      </Show>
    </div>
  );
}

/** A Visual as it came, never a blank tab: one in a shape this build does
 *  not draw, or one that breaks while drawing, says so. */
function Checked(props: {
  visual: VisualData;
  decisions: ReadonlyArray<Decision>;
  forks: ReadonlyArray<Fork>;
  canTake: boolean;
  yours?: YourReview;
}) {
  const drawable = () =>
    typeof props.visual.context?.says === "string" &&
    typeof props.visual.problem?.says === "string" &&
    typeof props.visual.solution?.says === "string" &&
    Array.isArray(props.visual.context.place?.rows) &&
    Array.isArray(props.visual.solution.place?.rows);
  return (
    <Show
      when={drawable()}
      fallback={
        <p class="visual-broken">
          This Visual is in a shape this page does not draw. Reload, or ask its author to send it
          again.
        </p>
      }
    >
      <Errored
        fallback={(error) => (
          <p class="visual-broken">
            This Visual cannot be drawn:{" "}
            {(() => {
              const thrown = error();
              return thrown instanceof Error ? thrown.message : String(thrown);
            })()}
          </p>
        )}
      >
        <Visual
          visual={props.visual}
          decisions={props.decisions}
          forks={props.forks}
          canTake={props.canTake}
          yours={props.yours}
        />
      </Errored>
    </Show>
  );
}

Visual.Checked = Checked;
Visual.Absent = Absent;
