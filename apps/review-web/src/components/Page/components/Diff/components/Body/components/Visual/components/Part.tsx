import type { JSX } from "@solidjs/web";
import { Show } from "solid-js";
import { Ties } from "./Ties";

/** One part of a Visual: its title with its ties, what it draws, and the
 *  author's note under it, said to be theirs. */
export function Part(props: {
  title: string;
  code: ReadonlyArray<string>;
  decision?: { readonly id: string; readonly title: string };
  note?: string;
  children: JSX.Element;
}) {
  return (
    <section class="visual-part">
      <header class="visual-part-head">
        <h3 class="visual-part-title">{props.title}</h3>
        <Ties code={props.code} decision={props.decision} />
      </header>
      {props.children}
      <Show when={props.note}>
        {(note) => (
          <p class="visual-note">
            <span>Author's note</span> {note()}
          </p>
        )}
      </Show>
    </section>
  );
}
