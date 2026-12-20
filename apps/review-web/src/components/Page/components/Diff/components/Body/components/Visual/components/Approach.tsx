import { createSignal, For, Show } from "solid-js";
import { takeReview } from "~/api";
import { gave } from "~/finishNow";
import { ticketId } from "~/ticket";

const PARTS = ["Context", "Problem", "Solution"] as const;

/** The reader's call on the approach: Agree approves the review, Disagree
 *  asks which part and what instead and asks for changes — the same take
 *  as finishing the review, said on the ticket as theirs. */
export function Approach() {
  const [disagreeing, setDisagreeing] = createSignal(false);
  const [part, setPart] = createSignal<(typeof PARTS)[number]>("Solution");
  const [instead, setInstead] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [said, setSaid] = createSignal<string | null>(null);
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
      setSaid(failed ? "Disagreed." : "Agreed.");
    } catch (error) {
      setSaid(`Not sent: ${String(error)}`);
    } finally {
      setSending(false);
    }
  };
  return (
    <section class="visual-approach">
      <div class="visual-approach-row">
        <p class="visual-story-name">The approach</p>
        <button
          type="button"
          class="btn btn-sm btn-outline rounded-full"
          disabled={sending()}
          onClick={() => void take("Agrees with the approach.", false)}
        >
          Agree
        </button>
        <button
          type="button"
          class={["btn btn-sm btn-outline rounded-full", { "btn-active": disagreeing() }]}
          disabled={sending()}
          onClick={() => setDisagreeing(!disagreeing())}
        >
          Disagree
        </button>
        <Show when={said()}>{(words) => <span class="visual-approach-said">{words()}</span>}</Show>
      </div>
      <Show when={disagreeing()}>
        <form
          class="visual-approach-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (instead().trim())
              void take(`Disagrees with the ${part().toLowerCase()}: ${instead().trim()}`, true);
          }}
        >
          <div class="visual-approach-parts" role="radiogroup" aria-label="Which part">
            <For each={PARTS}>
              {(each) => (
                <label class="visual-approach-part">
                  <input
                    type="radio"
                    class="radio radio-xs"
                    name="visual-part"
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
            value={instead()}
            onInput={(event) => setInstead(event.currentTarget.value)}
          />
          <button type="submit" class="btn btn-sm" disabled={sending() || !instead().trim()}>
            Disagree
          </button>
        </form>
      </Show>
    </section>
  );
}
