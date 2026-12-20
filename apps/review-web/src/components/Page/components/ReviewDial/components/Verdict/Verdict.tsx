import { createSignal, flush, Show } from "solid-js";
import type { ReviewedAs, Verdict as VerdictValue } from "~/data";
import { takeReview } from "~/api";
import { gave } from "~/finishNow";
import { hostNow } from "~/hostNow";
import { ticketId } from "~/ticket";
import { asksForChanges } from "~/strength";
import { Held } from "./components/Held";

/** What each verdict is called, at the head of its panel. */
const VERDICT_LABEL: Record<VerdictValue, string> = { approve: "Approve", "request-changes": "Request changes", comment: "Comment" };

/** What the reader's finish reads as, by the verdict they gave. */
const GAVE: Record<VerdictValue, ReviewedAs> = { comment: "commented", approve: "approved", "request-changes": "changes requested" };

/** What a verdict says on the collagen ticket when the reader gave no words. */
const SAID: Record<VerdictValue, string> = { comment: "", approve: "Approved.", "request-changes": "Changes requested — see my comments." };

/** Finishing the reader's review of someone else's change, as GitHub's
 *  "Finish your review" has it: their words on the whole, a verdict, and
 *  every comment pending in it, said at once — the comments in the room, and
 *  on the pull request as one review through their own gh when there is one
 *  to put them on; the verdict and words on the collagen ticket as their
 *  take, as their agent's post-review would. The verdict is the one picked
 *  on the dial; a must comment makes it a request for changes. A comment
 *  goes on the ticket as words alone: it approves nothing. */
export function Verdict(props: { verdict: VerdictValue; onDone: () => void }) {
  const [body, setBody] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [said, setSaid] = createSignal<string | null>(null);
  // on the pull request and in the room already, the ticket not told yet: a retry tells the ticket alone
  const [submitted, setSubmitted] = createSignal(false);
  const count = () => hostNow.pending().length;
  const pull = () => hostNow.host()?.pull ?? null;
  const onHost = () => hostNow.canWrite();
  /** a must in the review asks for changes: the whole review does, the host having one verdict for all of it */
  const musts = () => hostNow.pending().filter((draft) => asksForChanges(draft.body)).length;
  const chosen = (): VerdictValue => (musts() > 0 ? "request-changes" : props.verdict);
  /** pending comments whose code changed since they were written, or of
   *  another commit than the page shows: the review waits until each is kept
   *  or deleted (with no pull request to put them on, it does not — the room
   *  reads each where its code stands) */
  const held = () => (onHost() ? hostNow.pending().filter((draft) => !draft.posted && (draft.outdated !== undefined || hostNow.moved(draft))) : []);
  // words are needed only where nothing else says it: a verdict or comments do
  const ready = () => !sending() && held().length === 0 && (submitted() || chosen() === "approve" || body().trim().length > 0 || count() > 0);
  // one finish at a time: a second click while one is on its way sends nothing
  let busy = false;
  const send = async () => {
    if (busy || !ready()) return;
    busy = true;
    setSending(true);
    setSaid(null);
    // shown now: left to the finish's own read, it would show only once it is over
    flush();
    try {
      // the comments, and on the pull request the words and verdict too
      if (!submitted() && (onHost() || count() > 0)) {
        const result = await hostNow.submit(onHost() ? chosen() : "comment", onHost() ? body() : "");
        if ("error" in result) {
          // its words and verdict reached the pull request: only the room is left to tell
          if (result.onHost) setBody("");
          return setSaid(result.onHost ? result.error : `Not submitted: ${result.error}`);
        }
        setSubmitted(true);
      }
      // the verdict and words on the collagen ticket, as the reader's verdict
      const findings = body().trim() || SAID[chosen()] || (count() > 0 ? "See my comments on the code." : "");
      if (findings) {
        const taken = await takeReview(ticketId, findings, chosen() === "request-changes", chosen() === "comment");
        if ("error" in taken) return setSaid(submitted() ? `Review submitted, but not taken on the ticket: ${taken.error}` : `Not submitted: ${taken.error}`);
      }
      gave(GAVE[chosen()]);
      setSubmitted(false);
      setBody("");
      props.onDone();
    } catch (error) {
      setSaid(String(error));
    } finally {
      busy = false;
      setSending(false);
    }
  };
  return (
    <form
      class="review-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <div class="composer-head">
        <strong>{VERDICT_LABEL[chosen()]}</strong>
        <span>{count() === 0 ? "no comments pending" : count() === 1 ? "1 comment pending" : `${count()} comments pending`}</span>
      </div>
      <textarea
        class="textarea"
        placeholder={chosen() === "approve" || count() > 0 ? "Anything to add (optional)" : chosen() === "request-changes" ? "What should change" : "Leave a comment"}
        value={body()}
        onInput={(event) => setBody(event.currentTarget.value)}
        rows={4}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send();
        }}
      />
      <Show when={musts() > 0}>
        <p class="host-note left">{musts() === 1 ? "A must comment requests changes." : `${musts()} must comments request changes.`}</p>
      </Show>
      <Show when={!onHost()}>
        <p class="host-note left">{pull()?.mine ? `Self-authored pull request: it all stays in collagen.` : "No open pull request: it all goes on the ticket, in the room."}</p>
      </Show>
      <Show when={hostNow.unplaced().filter((draft) => !hostNow.isDraft(draft) && !held().some((other) => other.id === draft.id)).length}>
        {(stranded) => <p class="host-note left">{stranded() === 1 ? "1 pending comment sits" : `${stranded()} pending comments sit`} on lines this diff no longer shows — listed at the top of the page, to delete.</p>}
      </Show>
      <Held comments={held()} />
      <Show when={said()}>{(reason) => <p class="host-error">{reason()}</p>}</Show>
      <div class="composer-actions">
        <Show when={count() > 0}>
          <button type="button" class="btn btn-sm btn-soft btn-error discard" onClick={() => void hostNow.unpend(null)} title="Take every pending comment out of the review — said nowhere">
            Discard review
          </button>
        </Show>
        <button type="button" class="btn btn-sm" onClick={() => props.onDone()}>
          Cancel
        </button>
        <button type="submit" class="btn btn-primary btn-sm" disabled={!ready()} title={held().length > 0 ? "Keep or delete the comments above first" : undefined}>
          {sending() ? "Submitting…" : "Submit review"}
        </button>
      </div>
    </form>
  );
}
