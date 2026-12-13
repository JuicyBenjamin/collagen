import { Fold } from "~/components/Fold";

/** The full findings, folded beneath an answer: opened on the reader's click. */
export function More(props: { text: string }) {
  return (
    <Fold class="inv-more">
      <Fold.Trigger size="sm">Full findings</Fold.Trigger>
      <Fold.Panel>
        <p class="inv-plain">{props.text}</p>
      </Fold.Panel>
    </Fold>
  );
}
