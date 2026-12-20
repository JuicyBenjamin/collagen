import { For } from "solid-js";

/** A record before and after: its fields side by side, what the change
 *  added marked new, what it took out struck through, and what happens to
 *  what was stored before. */
export function Shape(props: { name: string; before: ReadonlyArray<string>; after: ReadonlyArray<string>; old: string }) {
  const kept = (field: string, other: ReadonlyArray<string>) => other.includes(field);
  return (
    <div class="visual-shape">
      <div class="visual-shape-side">
        <p class="visual-shape-head">Before</p>
        <ul class="visual-node element visual-fields">
          <li class="visual-fields-name">{props.name}</li>
          <For each={props.before}>{(field) => <li class={{ removed: !kept(field, props.after) }}>{field}</li>}</For>
        </ul>
      </div>
      <svg class="visual-key-line visual-shape-arrow" viewBox="0 0 32 8" aria-hidden="true">
        <path d="M0 4H30" marker-end="url(#visual-arrow-shape)" />
        <defs>
          <marker id="visual-arrow-shape" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0 0L8 4L0 8z" />
          </marker>
        </defs>
      </svg>
      <div class="visual-shape-side">
        <p class="visual-shape-head">After</p>
        <ul class="visual-node element visual-fields">
          <li class="visual-fields-name">{props.name}</li>
          <For each={props.after}>{(field) => <li class={{ new: !kept(field, props.before) }}>{field}</li>}</For>
        </ul>
      </div>
      <p class="visual-shape-old">
        <span>Stored before</span> {props.old}
      </p>
    </div>
  );
}
