import { Show } from "solid-js";
import type { AgentParts, Effort as EffortWord } from "~/data";
import { Bot, Effort } from "~/components/Icons";
import { Tip } from "~/components/Tip";

const LEVEL: Record<EffortWord, number> = { none: 0, minimal: 1, low: 1, medium: 2, high: 3, xhigh: 4, max: 5 };

/** Which agent wrote it, as marks: its harness, and how hard it thought;
 *  harness, model and effort in words on hover. */
export function Agent(props: { agent: AgentParts }) {
  const lines = () => [props.agent.harness, props.agent.model, props.agent.effort ? `${props.agent.effort} effort` : undefined].filter((line) => line !== undefined);
  return (
    <Tip lines={lines()}>
      <Bot size={16} />
      <Show when={props.agent.effort}>{(effort) => <Effort level={LEVEL[effort()]} size={16} />}</Show>
    </Tip>
  );
}
