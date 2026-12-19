import { For, Show, type Element } from "solid-js";
import { Toggle } from "@ui-sdk/solid/toggle";

/** A node that stands for more than a file: what is drawn of it on top,
 *  its name as the toggle that picks it, what its decisions are called, and
 *  the files that build it. */
export function Card(props: { id: string; name: string; said: ReadonlyArray<string>; files: ReadonlyArray<string>; look: ReadonlyArray<string>; children?: Element }) {
  return (
    <div class="card card-border card-sm picture-node" data-node={props.id}>
      {props.children}
      <div class="card-body">
        <Toggle value={props.id} title={props.name} class={[...props.look, "picture-name"]}>
          <span>{props.name}</span>
        </Toggle>
        <For each={props.said}>{(title) => <p class="picture-said">{title}</p>}</For>
        <Show when={props.files.length > 0}>
          <p class="picture-code">{props.files.join(", ")}</p>
        </Show>
      </div>
    </div>
  );
}
