import { Show } from "solid-js";
import { Fold } from "~/components/Fold";
import { Markdown } from "~/components/Markdown";

/** A comment in full, as its AI wrote it: one step away from the short
 *  words shown, closed until the reader opens it. */
export function Detail(props: { text: string | undefined }) {
  return (
    <Show when={props.text}>
      {(text) => (
        <Fold class="comment-detail">
          <Fold.Trigger class="detail-toggle">In full</Fold.Trigger>
          <Fold.Panel class="detail-body">
            <Markdown text={text()} />
          </Fold.Panel>
        </Fold>
      )}
    </Show>
  );
}
