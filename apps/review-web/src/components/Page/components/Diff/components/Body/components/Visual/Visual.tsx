import { Errored, For, Show } from "solid-js";
import type {
  Decision,
  Fork,
  Visual as VisualData,
  VisualFlow,
  VisualGraph,
  VisualNode,
  VisualReference,
  YourReview,
} from "~/data";
import { Approach } from "./components/Approach";
import { Interface } from "./components/Interface";
import { Story } from "./components/Story";
import { Key } from "./components/Key";
import { Picture } from "./components/Picture";
import { Change } from "./components/Change";
import { Part } from "./components/Part";
import { DataModel } from "./components/DataModel";
import { Absent } from "./components/Absent";
import { Thing } from "./components/Thing";

/** One flow as a graph, step by step: what they see (a box), what they do
 *  (a pill), what they get (a rounded box), on one line from start to end;
 *  each failure hangs dashed off the action it happens at. What a step gets
 *  is what the next one sees, drawn once. */
const graphOf = (flow: VisualFlow): VisualGraph => {
  const nodes: Array<{ -readonly [key in keyof VisualNode]: VisualNode[key] }> = [];
  const links: Array<VisualGraph["links"][number]> = [];
  // where each step's action is: its own pill, or a button inside the scene it acts on
  const actions: Array<string> = [];
  let last = "start";
  flow.steps.forEach((step, at) => {
    // what a step leads to is what the next one starts from, by its label
    const previous = flow.steps[at - 1]?.result;
    const seen =
      previous !== undefined &&
      step.element.label !== undefined &&
      step.element.label === previous.label;
    if (!seen) {
      nodes.push({
        id: `see${at}`,
        kind: "element",
        description: step.element.description,
        label: step.element.label,
        example: step.element.example,
      });
      links.push({ from: last, to: `see${at}` });
      last = `see${at}`;
    }
    const scene = nodes.find((node) => node.id === last);
    if (scene?.example?.items.some((item) => item.highlighted === true)) {
      scene.button = step.action;
      actions.push(last);
    } else {
      nodes.push({
        id: `do${at}`,
        kind: "action",
        description: step.action.description,
        label: step.action.label,
      });
      links.push({ from: last, to: `do${at}` });
      actions.push(`do${at}`);
    }
    nodes.push({
      id: `get${at}`,
      kind: "state",
      description: step.result.description,
      label: step.result.label,
      example: step.result.example,
    });
    links.push({ from: actions[at]!, to: `get${at}` });
    last = `get${at}`;
  });
  links.push({ from: last, to: "end" });
  (flow.failures ?? []).forEach((failure, at) => {
    nodes.push({ id: `fail${at}`, kind: "state", description: failure.result });
    const from = actions[failure.step - 1];
    if (from !== undefined)
      links.push({ from, to: `fail${at}`, label: failure.cause, failure: true });
  });
  return { nodes, links };
};

/** An automation as a graph: its trigger, its handler in the code (double
 *  sides), the result a person notices. */
const automationOf = (automation: {
  readonly trigger: string;
  readonly handler: VisualReference;
  readonly result: string;
}): VisualGraph => ({
  nodes: [
    { id: "trigger", kind: "event", description: automation.trigger },
    {
      id: "handler",
      kind: "function",
      description: automation.handler.description,
      label: automation.handler.label,
    },
    { id: "result", kind: "state", description: automation.result },
  ],
  links: [
    { from: "start", to: "trigger" },
    { from: "trigger", to: "handler" },
    { from: "handler", to: "result" },
    { from: "result", to: "end" },
  ],
});

/** What the change does, as its author's AI answered collagen's questions:
 *  the key, then each part in its block's shape, each a click from its code
 *  and its decision; then each part no block fits, said in one line, with
 *  the block it needs to propose. */
export function Visual(props: {
  visual: VisualData;
  decisions: ReadonlyArray<Decision>;
  forks: ReadonlyArray<Fork>;
  /** the reader can give a verdict on the review: Agree or Disagree with its approach */
  canTake: boolean;
  /** the reader's own verdict on the review, as the room has it */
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
  // the problem's source: the task's goal, or a decision on the review
  const source = () =>
    props.visual.problem.source === "goal"
      ? "From the task's goal"
      : `From the decision “${tied(props.visual.problem.source)?.title ?? props.visual.problem.source}”`;
  const filesOf = (flow: VisualFlow) => [
    ...flow.steps.flatMap((step) => [step.element.file, step.action.file, step.result.file]),
    ...(flow.failures ?? []).map((failure) => failure.file),
  ];
  return (
    <div class="visual">
      <Story visual={props.visual} source={source()} />
      <div class="visual-blocks">
        <Key visual={blocks()} />
        <For each={blocks().flows ?? []}>
          {(flow) => (
            <Part title={flow.title} code={filesOf(flow)} decision={tied(flow.decision)}>
              <p class="visual-location">{flow.location}</p>
              <Picture graph={graphOf(flow)} />
            </Part>
          )}
        </For>
        <For each={blocks().automations ?? []}>
          {(automation) => (
            <Part
              title={automation.title}
              code={[automation.handler.file]}
              decision={tied(automation.decision)}
            >
              <Picture graph={automationOf(automation)} />
            </Part>
          )}
        </For>
        <For each={blocks().permissions ?? []}>
          {(permission) => (
            <Part
              title={permission.title}
              code={[permission.action.file]}
              decision={tied(permission.decision)}
            >
              <Change
                kind="action"
                thing={permission.action}
                across
                rows={[
                  { name: "Before", text: permission.before },
                  { name: "After", text: permission.after },
                ]}
              />
            </Part>
          )}
        </For>
        <For each={blocks().dataModels ?? []}>
          {(model) => (
            <Part title={model.title} code={[model.name.file]} decision={tied(model.decision)}>
              <DataModel
                name={model.name}
                before={model.before}
                after={model.after}
                existingData={model.existingData}
              />
            </Part>
          )}
        </For>
        <For each={blocks().removals ?? []}>
          {(removal) => (
            <Part
              title={removal.title}
              code={[removal.removed.file]}
              decision={tied(removal.decision)}
            >
              <Change
                kind="element"
                thing={removal.removed}
                removed
                rows={[{ name: "Replacement", text: removal.replacement }]}
              />
            </Part>
          )}
        </For>
        <For each={blocks().unchanged ?? []}>
          {(unchanged) => (
            <Part
              title={unchanged.title}
              code={unchanged.items.map((item) => item.file)}
              decision={tied(unchanged.decision)}
            >
              <ul class="visual-unchanged">
                <For each={unchanged.items}>
                  {(item) => (
                    <li class="visual-node visual-static element">
                      <Thing description={item.description} label={item.label} />
                    </li>
                  )}
                </For>
              </ul>
            </Part>
          )}
        </For>
        <For each={blocks().interfaces ?? []}>
          {(contract) => (
            <Part
              title={contract.name.description}
              code={[contract.name.file]}
              decision={tied(contract.decision)}
            >
              <Interface contract={contract} />
            </Part>
          )}
        </For>
      </div>
      <For each={blocks().unsupported ?? []}>
        {(gap) => (
          <p class="visual-unsupported">
            <span>No block fits</span> {gap.item}: {gap.reason}.{" "}
            <Show when={gap.issue}>
              {(issue) => (
                <a class="link link-hover" href={issue()} target="_blank" rel="noreferrer">
                  Propose a block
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
    typeof props.visual.context?.summary === "string" &&
    typeof props.visual.problem?.summary === "string" &&
    typeof props.visual.solution?.summary === "string" &&
    Array.isArray(props.visual.context.example?.items) &&
    Array.isArray(props.visual.solution.example?.items);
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
