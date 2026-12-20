import { createSignal, For, Show } from "solid-js";
import { takeReview } from "~/api";
import type { YourReview } from "~/data";
import { gave, withGiven } from "~/finishNow";
import { hostNow } from "~/hostNow";
import { Appear } from "~/components/Appear";
import { Reviewed } from "~/components/Page/components/ReviewDial";
import { ticketId } from "~/ticket";
import { yourReview } from "~/yourReview";

const PARTS = ["Context", "Problem", "Solution"] as const;

/** The reader's call on the approach, set apart from the drawing as the
 *  page's own control: a plain question and the page's buttons. Agree
 *  approves the review, Disagree asks which part and what instead and asks
 *  for changes: the same take as the review pill's, so once given it shows
 *  here as there, what and when, until the change moves after it. */
export function Approach(props: { yours: YourReview | undefined }) {
  const [disagreeing, setDisagreeing] = createSignal(false);
  const [part, setPart] = createSignal<(typeof PARTS)[number]>("Solution");
  const [instead, setInstead] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [said, setSaid] = createSignal<string | null>(null);
  const [again, setAgain] = createSignal(false);
  /** the reader's take while it stands, as the pill reads it */
  const done = () => {
    const finish = withGiven(yourReview(props.yours, hostNow.host()));
    return finish &&
      !finish.since &&
      (finish.as === "approved" || finish.as === "changes requested")
      ? finish
      : null;
  };
  const take = async (findings: string, failed: boolean) => {
    if (sending()) return;
    setSending(true);
    setSaid(null);
    try {
      const taken = await takeReview(ticketId, findings, failed);
      if ("error" in taken) return setSaid(`Not sent: ${taken.error}`);
      gave(failed ? "changes requested" : "approved");
      setDisagreeing(false);
      setInstead("");
      setAgain(false);
    } catch (error) {
      setSaid(`Not sent: ${String(error)}`);
    } finally {
      setSending(false);
    }
  };
  return (
    <section class="approach" aria-labelledby="approach-question">
      <h2 id="approach-question" class="approach-question">
        Is this the right approach?
      </h2>
      <Show when={done()}>
        {(finish) => (
          <Reviewed
            yours={finish()}
            again={again()}
            pressable
            compact={false}
            onAgain={() => setAgain(!again())}
          />
        )}
      </Show>
      <Show when={!done() || again()}>
        <div class="approach-buttons">
          <button
            type="button"
            class="btn btn-primary btn-sm"
            disabled={sending()}
            onClick={() => void take("Agrees with the approach.", false)}
          >
            Agree
          </button>
          <button
            type="button"
            class={["btn btn-sm", { "btn-active": disagreeing() }]}
            aria-expanded={disagreeing() ? "true" : "false"}
            disabled={sending()}
            onClick={() => setDisagreeing(!disagreeing())}
          >
            Disagree
          </button>
        </div>
      </Show>
      <Appear when={disagreeing() && (!done() || again())}>
        {() => (
          <form
            class="approach-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (instead().trim())
                void take(`Disagrees with the ${part().toLowerCase()}: ${instead().trim()}`, true);
            }}
          >
            <div class="approach-parts" role="radiogroup" aria-label="Which part">
              <For each={PARTS}>
                {(each) => (
                  <label class="approach-part">
                    <input
                      type="radio"
                      class="radio radio-xs"
                      name="approach-part"
                      checked={part() === each}
                      onChange={() => setPart(each)}
                    />
                    {each}
                  </label>
                )}
              </For>
            </div>
            <textarea
              class="textarea"
              rows={3}
              placeholder="What instead"
              aria-label="What instead"
              value={instead()}
              onInput={(event) => setInstead(event.currentTarget.value)}
            />
            <button
              type="submit"
              class="btn btn-primary btn-sm"
              disabled={sending() || !instead().trim()}
            >
              Send
            </button>
          </form>
        )}
      </Appear>
      <Show when={said()}>{(words) => <p class="host-error">{words()}</p>}</Show>
    </section>
  );
}
