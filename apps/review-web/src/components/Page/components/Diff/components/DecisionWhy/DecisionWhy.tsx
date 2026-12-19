import { Show } from "solid-js";
import { NO_TITLE, type Decision } from "~/data";
import { assumedNow } from "~/assumedNow";
import { AssumedMark, AssumedWhy, VerdictMark } from "./components/Assumption";
import { ToldWhy } from "./components/ToldWhy";

/** A decision's own words: its headline, what was done, what guided it,
 *  how the person steered it and what the agent reasoned. Where a heading
 *  already says its headline, a caller composes its parts without it. */
export function DecisionWhy(props: { decision: Decision }) {
  return (
    <>
      <DecisionWhy.Mark decision={props.decision} />
      <DecisionWhy.Headline decision={props.decision} />
      <DecisionWhy.Reasons decision={props.decision} />
    </>
  );
}

/** Whether it is a guess, and what its author made of one. */
DecisionWhy.Mark = function Mark(props: { decision: Decision }) {
  return (
    <Show
      when={assumedNow.isGuess(props.decision)}
      fallback={<VerdictMark verdict={props.decision.verdict} />}
    >
      <AssumedMark
        {...(props.decision.confidence ? { confidence: props.decision.confidence } : {})}
      />
    </Show>
  );
};

/** Its title and what was done. */
DecisionWhy.Headline = function Headline(props: { decision: Decision }) {
  return (
    <>
      <p
        class={[
          "why-title",
          { untitled: !props.decision.title, wrong: props.decision.verdict === "wrong" },
        ]}
      >
        {props.decision.title ?? NO_TITLE}
      </p>
      <p class={["why-what", { wrong: props.decision.verdict === "wrong" }]}>
        {props.decision.what}
      </p>
    </>
  );
};

/** What guided it, the person's words and the agent's — or, on a guess, what it rests on. */
DecisionWhy.Reasons = function Reasons(props: { decision: Decision }) {
  return (
    <>
      <Show
        when={assumedNow.isGuess(props.decision)}
        fallback={
          <>
            {/* a reason read from the author's AI, answering a reader's question: said so, not taken for their word */}
            <Show when={props.decision.basis}>
              {(basis) => (
                <div class="why-part">
                  <p class="who">Read from their AI</p>
                  <p class="quote">{basis()}</p>
                </div>
              )}
            </Show>
            <ToldWhy decision={props.decision} />
          </>
        }
      >
        <AssumedWhy decision={props.decision} />
      </Show>
      <Show when={props.decision.guess}>
        {(guess) => (
          <div class="why-part guessed">
            <p class="who">The AI had guessed</p>
            <p>
              {guess().what}
              {guess().why ? ` — ${guess().why}` : ""}
            </p>
          </div>
        )}
      </Show>
    </>
  );
};
