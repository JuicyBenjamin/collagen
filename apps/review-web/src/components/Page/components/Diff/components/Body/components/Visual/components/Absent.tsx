import { createSignal, Show } from "solid-js";
import { askVisual } from "~/api";
import { ticketId } from "~/ticket";

/** A review with no Visual: the fact, in one line, and the reader's ask for one. */
export function Absent(props: {
  noVisualReason?: string;
  visualOff?: boolean;
  asked?: "asked" | "declined";
  canAsk: boolean;
}) {
  const [asked, setAsked] = createSignal(false);
  const [said, setSaid] = createSignal<string | null>(null);
  const [sending, setSending] = createSignal(false);
  const ask = async () => {
    if (sending()) return;
    setSending(true);
    setSaid(null);
    try {
      const sent = await askVisual(ticketId);
      if ("error" in sent) setSaid(`Not sent: ${sent.error}`);
      else setAsked(true);
    } catch (error) {
      setSaid(`Not sent: ${String(error)}`);
    } finally {
      setSending(false);
    }
  };
  const line = () =>
    props.noVisualReason
      ? `Nothing to draw: ${props.noVisualReason}`
      : props.asked === "declined"
        ? "Declined by the author."
        : asked() || props.asked === "asked"
          ? "Asked."
          : props.visualOff
            ? "Turned off by the author."
            : "Not drawn yet.";
  return (
    <div class="visual-absent">
      <p>{line()}</p>
      <Show when={props.canAsk && !props.noVisualReason && !props.asked && !asked()}>
        <button
          type="button"
          class="btn btn-sm btn-outline rounded-full"
          disabled={sending()}
          onClick={ask}
        >
          Ask for a Visual
        </button>
      </Show>
      <Show when={said()}>{(text) => <p class="host-error">{text()}</p>}</Show>
    </div>
  );
}
