import { For } from "solid-js";
import type { VisualField, VisualReference } from "~/data";
import { Thing } from "./Thing";

/** A data model before and after: its fields side by side, each by what
 *  it holds (its name in the code is checked, never shown), what the change
 *  added marked new, what it removed struck through, and what happens to
 *  the existing data. */
export function DataModel(props: {
  name: VisualReference;
  before: ReadonlyArray<VisualField>;
  after: ReadonlyArray<VisualField>;
  existingData: string;
}) {
  const kept = (field: VisualField, other: ReadonlyArray<VisualField>) =>
    other.some((each) => each.label === field.label);
  return (
    <div class="visual-data-model">
      <div class="visual-data-model-side">
        <p class="visual-data-model-head">Before</p>
        <ul class="visual-node element visual-fields">
          <li class="visual-fields-name">
            <Thing description={props.name.description} label={props.name.label} />
          </li>
          <For each={props.before}>
            {(field) => (
              <li class={{ removed: !kept(field, props.after) }}>
                <Thing description={field.description} />
              </li>
            )}
          </For>
        </ul>
      </div>
      <svg class="visual-key-line visual-data-model-arrow" viewBox="0 0 32 8" aria-hidden="true">
        <path d="M0 4H30" marker-end="url(#visual-arrow-data-model)" />
        <defs>
          <marker
            id="visual-arrow-data-model"
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="8"
            markerHeight="8"
            orient="auto"
          >
            <path d="M0 0L8 4L0 8z" />
          </marker>
        </defs>
      </svg>
      <div class="visual-data-model-side">
        <p class="visual-data-model-head">After</p>
        <ul class="visual-node element visual-fields">
          <li class="visual-fields-name">
            <Thing description={props.name.description} label={props.name.label} />
          </li>
          <For each={props.after}>
            {(field) => (
              <li class={{ new: !kept(field, props.before) }}>
                <Thing description={field.description} />
              </li>
            )}
          </For>
        </ul>
      </div>
      <p class="visual-data-model-existing">
        <span>Existing data</span> {props.existingData}
      </p>
    </div>
  );
}
