import { Show } from "solid-js";

/** A thing as a reader meets it: what it is, in plain words, and beneath
 *  it, smaller, its label as the code has it, so the two read as one. */
export function Thing(props: { is: string; label?: string }) {
  return (
    <span class="visual-thing">
      <span class="visual-is">{props.is}</span>
      <Show when={props.label}>{(label) => <span class="visual-label">“{label()}”</span>}</Show>
    </span>
  );
}
