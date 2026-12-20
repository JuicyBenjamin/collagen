import type { JSX } from "@solidjs/web";
import { Ties } from "./Ties";

/** One part of a Visual: its title with its ties and what it draws,
 *  nothing else. */
export function Part(props: {
  title: string;
  code: ReadonlyArray<string>;
  decision?: { readonly id: string; readonly title: string };
  children: JSX.Element;
}) {
  return (
    <section class="visual-part">
      <header class="visual-part-head">
        <h3 class="visual-part-title">{props.title}</h3>
        <Ties code={props.code} decision={props.decision} />
      </header>
      {props.children}
    </section>
  );
}
