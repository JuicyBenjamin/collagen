import { For, Show } from "solid-js";
import { readCode, readDecision } from "../../../read";

/** A part's ties: each of its files, a click to its code, and its decision,
 *  a click to it on the Timeline. */
export function Ties(props: { code: ReadonlyArray<string>; decision?: { readonly id: string; readonly title: string } }) {
  // a file once, however many of its lines the part names
  const files = () => [...new Set(props.code.map((where) => where.replace(/:\d.*$/, "")))];
  const name = (file: string) => file.slice(file.lastIndexOf("/") + 1);
  return (
    <div class="visual-ties">
      <For each={files()}>
        {(file) => (
          <button type="button" class="link link-hover" title={file} onClick={() => readCode(file)}>
            {name(file)}
          </button>
        )}
      </For>
      <Show when={props.decision}>
        {(decision) => (
          <button type="button" class="link link-hover visual-decision" onClick={() => readDecision(decision().id)}>
            {decision().title}
          </button>
        )}
      </Show>
    </div>
  );
}
