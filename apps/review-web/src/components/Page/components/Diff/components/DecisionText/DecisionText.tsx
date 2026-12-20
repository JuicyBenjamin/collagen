import { Show } from "solid-js";
import { NO_TITLE, type Decision } from "~/data";
import { assumedNow } from "~/assumedNow";
import { AssumedMark, AssumedReasons, VerdictMark } from "./components/Assumption";
import { ToldReasons } from "./components/ToldReasons";
import { Design } from "../Design";

/** A decision's own words: its headline, what was done, what guided it,
 *  how the person steered it and what the agent reasoned, and the spot on a
 *  canvas it was about. Where a heading
 *  already says its headline, a caller composes its parts without it. */
export function DecisionText(props: { decision: Decision }) {
  return (
    <>
      <DecisionText.Mark decision={props.decision} />
      <DecisionText.Headline decision={props.decision} />
      <DecisionText.Reasons decision={props.decision} />
      <DecisionText.Design decision={props.decision} />
    </>
  );
}

/** The spot on a canvas it was about, when its task's log recorded one. */
DecisionText.Design = function DesignPart(props: { decision: Decision }) {
  return <Show when={props.decision.design}>{(design) => <Design design={design()} />}</Show>;
};

/** Whether it is a guess, and what its author made of one. */
DecisionText.Mark = function Mark(props: { decision: Decision }) {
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
DecisionText.Headline = function Headline(props: { decision: Decision }) {
  return (
    <>
      <p
        class={[
          "decisions-title",
          { untitled: !props.decision.title, wrong: props.decision.verdict === "wrong" },
        ]}
      >
        {props.decision.title ?? NO_TITLE}
      </p>
      <p class={["decisions-what", { wrong: props.decision.verdict === "wrong" }]}>
        {props.decision.what}
      </p>
    </>
  );
};

/** What guided it, the person's words and the agent's — or, on a guess, what it rests on. */
DecisionText.Reasons = function Reasons(props: { decision: Decision }) {
  return (
    <>
      <Show
        when={assumedNow.isGuess(props.decision)}
        fallback={
          <>
            {/* a reason read from the author's AI, answering a reader's question: said so, not taken for their word */}
            <Show when={props.decision.basis}>
              {(basis) => (
                <div class="decisions-part">
                  <p class="who">Read from their AI</p>
                  <p class="quote">{basis()}</p>
                </div>
              )}
            </Show>
            <ToldReasons decision={props.decision} />
          </>
        }
      >
        <AssumedReasons decision={props.decision} />
      </Show>
      <Show when={props.decision.guess}>
        {(guess) => (
          <div class="decisions-part guessed">
            <p class="who">The AI had guessed</p>
            <p>
              {guess().what}
              {guess().reason ? ` — ${guess().reason}` : ""}
            </p>
          </div>
        )}
      </Show>
    </>
  );
};
