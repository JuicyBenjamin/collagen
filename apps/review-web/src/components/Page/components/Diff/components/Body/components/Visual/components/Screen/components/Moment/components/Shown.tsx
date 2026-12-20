import { Match, Show, Switch } from "solid-js";
import type { VisualShown } from "~/data";

/** One thing on the screen, as what it is: a heading, a line, an option
 *  with its mark and its button, a row, a button, a field. What this moment
 *  changed is lit; what is pressed next is ringed. */
export function Shown(props: { shown: VisualShown }) {
  const button = (label: string, filled: boolean) => <span class={["btn btn-xs btn-primary", filled ? "" : "btn-outline", { "visual-pressed": props.shown.pressed === true }]}>{label}</span>;
  const mark = () => (
    <span class="visual-mark">
      <Show when={props.shown.mark}>{(words) => <span class={["badge badge-sm badge-soft", props.shown.picked ? "badge-success" : props.shown.lit ? "badge-primary" : "badge-ghost"]}>{words()}</span>}</Show>
    </span>
  );
  return (
    <div class={["visual-shown", props.shown.kind, { lit: props.shown.lit === true }]}>
      <Switch>
        <Match when={props.shown.kind === "heading"}>
          <span class="visual-heading">{props.shown.label}</span>
        </Match>
        <Match when={props.shown.kind === "text"}>
          <span class="visual-text">{props.shown.label}</span>
        </Match>
        <Match when={props.shown.kind === "option"}>
          <input type="radio" class="radio radio-xs" checked={props.shown.picked === true} aria-label={props.shown.label} />
          <span class="visual-label">{props.shown.label}</span>
          {mark()}
          <span class="visual-beside">{props.shown.button ? button(props.shown.button, false) : null}</span>
        </Match>
        <Match when={props.shown.kind === "row"}>
          <span class="visual-label">{props.shown.label}</span>
          {mark()}
        </Match>
        <Match when={props.shown.kind === "button"}>{button(props.shown.label, true)}</Match>
        <Match when={props.shown.kind === "field"}>
          <input class="input input-sm" placeholder={props.shown.label} aria-label={props.shown.label} />
          <Show when={props.shown.button}>{(label) => button(label(), true)}</Show>
        </Match>
      </Switch>
    </div>
  );
}
