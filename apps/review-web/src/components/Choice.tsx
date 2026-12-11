import { For } from "solid-js";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";

// One of a few, picked by pressing it: which part of a list is shown. One is
// always picked.

export function Choice<Value extends string>(props: {
  readonly label: string;
  readonly value: Value;
  readonly options: ReadonlyArray<{ readonly value: Value; readonly label: string; readonly count?: number }>;
  readonly onChange: (value: Value) => void;
}) {
  return (
    <ToggleGroup class="choice" value={[props.value]} deselectable={false} aria-label={props.label} onValueChange={([value]) => value !== undefined && props.onChange(value as Value)}>
      <For each={props.options}>
        {(option) => (
          <Toggle value={option.value} class={{ "btn btn-sm": true, "btn-soft btn-primary": option.value === props.value, "btn-ghost": option.value !== props.value }}>
            {option.label}
            {option.count === undefined ? null : <span class="choice-count">{option.count}</span>}
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  );
}
