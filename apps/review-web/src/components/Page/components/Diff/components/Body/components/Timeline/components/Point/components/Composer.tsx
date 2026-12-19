import { createSignal, Show } from "solid-js";
import type { CommentSpot } from "~/data";
import { hostNow } from "~/hostNow";
import { Fold } from "~/components/Fold";

/** The reader's road at a fork in the road: the one that was better, and
 *  why, into their review — on the fork's lines, said with the rest when
 *  they finish it. The box keeps its words until it is taken, and says the
 *  reason if refused. */
export function Composer(props: { spot: CommentSpot; forkOf: string }) {
  const [open, setOpen] = createSignal(false);
  const [body, setBody] = createSignal("");
  const [sending, setSending] = createSignal(false);
  const [refused, setRefused] = createSignal<string | null>(null);
  const send = async () => {
    if (body().trim().length === 0 || sending()) return;
    setSending(true);
    setRefused(null);
    try {
      const result = await hostNow.addToReview(props.spot, body().trim(), props.forkOf);
      if ("error" in result) return void setRefused(result.error);
      setBody("");
      setOpen(false);
    } catch (error) {
      setRefused(String(error));
    } finally {
      setSending(false);
    }
  };
  return (
    <Fold class="point-fork-new" open={open()} onOpenChange={setOpen}>
      <Fold.Trigger>Another road was better</Fold.Trigger>
      <Fold.Panel>
        <form
          class="point-composer"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <textarea
            class="textarea"
            rows={2}
            placeholder="Which road, and why?"
            value={body()}
            ref={(element) => requestAnimationFrame(() => open() && element.focus({ preventScroll: true }))}
            onInput={(event) => setBody(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) void send();
              if (event.key === "Escape") setOpen(false);
            }}
          />
          <Show when={refused()}>{(reason) => <p class="host-error">{reason()}</p>}</Show>
          <div class="composer-actions">
            <button type="button" class="btn btn-sm" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="submit" class="btn btn-primary btn-sm" disabled={sending() || body().trim().length === 0} title="Into your review, said when you finish it">
              {sending() ? "Adding…" : "Add to review"}
            </button>
          </div>
        </form>
      </Fold.Panel>
    </Fold>
  );
}
