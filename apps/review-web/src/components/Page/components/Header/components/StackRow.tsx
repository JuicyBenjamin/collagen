import { For, Show } from "solid-js";
import type { ReviewPageHead, Stack, StackStep } from "~/data";
import { Appear } from "~/components/Appear";
import { hostNow } from "~/hostNow";

/** One step of the stack: a pull request (by number, its title on hover), a
 *  review in the room, or the trunk — each opens where it is read. */
function Step(props: { step: StackStep }) {
  const text = () => (props.step.number !== undefined ? `#${props.step.number}` : props.step.label);
  return (
    <Show when={props.step.url} fallback={<span class={["stack-step", props.step.kind]}>{text()}</span>}>
      {(url) => (
        <a class={["stack-step", props.step.kind]} href={url()} title={`${props.step.label} — ${props.step.branch}`} {...(props.step.kind === "pull" ? { target: "_blank", rel: "noreferrer" } : {})}>
          {text()}
        </a>
      )}
    </Show>
  );
}

/** The branch's place from the bottom, and how many the stack holds — the
 *  trunk not one of them, a split counted once — as the TUI's list says it. */
const placeOf = (stack: Stack): { readonly at: number; readonly of: number } => {
  const at = stack.below.filter((step) => step.kind !== "trunk").length + 1;
  return { at, of: at + stack.above.length + (stack.split.length > 0 ? 1 : 0) };
};

/** Where the review's branch sits when it is part of a stack: what it is
 *  built on, from the trunk up, then this one, then what builds on it — read
 *  from the host's open pull requests and the room's own reviews. Nothing
 *  when the branch stands alone on the trunk. The room's part comes with
 *  the head, so the row stands from the first paint; the host's adds to it. */
export function StackRow(props: { head: ReviewPageHead }) {
  return (
    <Appear when={hostNow.view() ? hostNow.stack() : (props.head.stack ?? null)}>
      {(stack) => (
        <div class="stack-row" role="navigation" aria-label="The stack this branch sits in">
          <span class="who" title="This branch's place in the stack, from the bottom, of how many branches it holds">
            ⧉ Stack {placeOf(stack()).at} of {placeOf(stack()).of}
          </span>
          <For each={stack().below}>
            {(step) => (
              <>
                <Step step={step} />
                <span class="stack-sep">›</span>
              </>
            )}
          </For>
          <span class="stack-step here" title={stack().here.branch} aria-current="step">
            {stack().here.number !== undefined ? `#${stack().here.number}` : stack().here.label}
          </span>
          <For each={stack().above}>
            {(step) => (
              <>
                <span class="stack-sep">›</span>
                <Step step={step} />
              </>
            )}
          </For>
          <Show when={stack().split.length > 0}>
            <span class="stack-sep">›</span>
            <span class="stack-split" title="Several branches build on this one">
              <For each={stack().split}>
                {(step, index) => (
                  <>
                    {index() > 0 ? <span class="stack-sep"> / </span> : null}
                    <Step step={step} />
                  </>
                )}
              </For>
            </span>
          </Show>
        </div>
      )}
    </Appear>
  );
}
