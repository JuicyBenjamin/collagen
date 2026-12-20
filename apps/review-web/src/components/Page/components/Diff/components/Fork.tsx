import { Markdown } from "~/components/Markdown";
import { For, Show } from "solid-js";
import type { Fork as ForkData } from "~/data";
import { assumedNow } from "~/assumedNow";
import { Design } from "./Design";

/** A fork: the options it had — the one taken, then each not
 *  taken — why, and whose call; or, on a review built from assumptions, a
 *  turn the AI thinks was taken and what that rests on; and the spot on a
 *  canvas it was about. Its parts stand alone too: the timeline shows the
 *  options at once and the reason on a click. */
export function Fork(props: { fork: ForkData }) {
  return (
    <div class={["fork", { assumed: assumedNow.isGuess(props.fork), wrong: props.fork.verdict === "wrong" }]} title={props.fork.at}>
      <p class="who">{props.fork.title ?? "Fork"}</p>
      <Fork.Options fork={props.fork} />
      <Fork.Reason fork={props.fork} />
    </div>
  );
}

/** The options a fork had: the one taken first, carrying on along the line
 *  at full strength, and each not taken ending, dim, on a dashed stub. The
 *  form says which was taken; the words are for screen readers alone. */
Fork.Options = function Options(props: { fork: ForkData }) {
  return (
    <ul class="fork-options">
      <li class="fork-option taken" aria-label={`Taken: ${props.fork.chose}`}>
        <span class="fork-stub" aria-hidden="true">
          <i />
        </span>
        <span>{props.fork.chose}</span>
      </li>
      <For each={props.fork.options ?? [props.fork.instead]}>
        {(option) => (
          <li class="fork-option" aria-label={`Not taken: ${option}`}>
            <span class="fork-stub" aria-hidden="true">
              <i />
            </span>
            <span>{option}</span>
          </li>
        )}
      </For>
    </ul>
  );
};

/** Whose call the turn was, or how sure the AI is of one it assumed: nothing when nobody said. */
const whose = (fork: ForkData): string =>
  assumedNow.isGuess(fork)
    ? `Assumed${fork.confidence ? `, ${fork.confidence} confidence` : ""}`
    : fork.verdict
      ? `Guessed, ${fork.verdict === "confirmed" ? "confirmed" : fork.verdict === "corrected" ? "corrected" : "wrong"} by ${assumedNow.claimedBy() ?? "its author"}`
      : fork.by === "user"
        ? "Decided by person"
        : fork.by === "agent"
          ? "Decided by agent"
          : "";

/** Why the option was taken and whose call it was — or that it is assumed,
 *  what it rests on, and what the AI had guessed — and its canvas spot. */
Fork.Reason = function Reason(props: { fork: ForkData }) {
  return (
    <>
      <div class="fork-reason">
        <Markdown text={props.fork.reason} />
      </div>
      <Show when={whose(props.fork)}>{(said) => <p class="fork-basis">{said()}</p>}</Show>
      <Show when={assumedNow.isGuess(props.fork) && props.fork.basis}>
        <p class="fork-basis">Rests on: {props.fork.basis}</p>
      </Show>
      <Show when={props.fork.guess}>{(guess) => <p class="fork-basis">The AI had guessed: {guess().what}{guess().reason ? ` — ${guess().reason}` : ""}</p>}</Show>
      <Show when={props.fork.design}>{(design) => <Design design={design()} />}</Show>
    </>
  );
};
