import { For } from "solid-js";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";

// One of a few, picked by pressing it: which part of a list is shown, which
// way a file reads. One stays picked, unless the caller can let it go
// (onClear): then pressing the picked one again picks none.

type Tone = "primary" | "error" | "neutral";

const PRESSED: Readonly<Record<Tone, string>> = { primary: "btn-soft btn-primary", error: "btn-soft btn-error", neutral: "btn-soft btn-neutral" };

export function Choice<Value extends string>(props: {
  readonly label: string;
  readonly value: Value | null;
  readonly options: ReadonlyArray<{ readonly value: Value; readonly label: string; readonly count?: number; readonly title?: string; readonly tone?: Tone }>;
  readonly onChange: (value: Value) => void;
  readonly onClear?: () => void;
  readonly size?: "xs" | "sm";
}) {
  return (
    <ToggleGroup
      class="choice"
      value={props.value === null ? [] : [props.value]}
      deselectable={props.onClear !== undefined}
      aria-label={props.label}
      onValueChange={([value]) => (value === undefined ? props.onClear?.() : props.onChange(value as Value))}
    >
      <For each={props.options}>
        {(option) => (
          <Toggle
            value={option.value}
            title={option.title}
            class={["btn", props.size === "xs" ? "btn-xs" : "btn-sm", option.value === props.value ? PRESSED[option.tone ?? "primary"] : "btn-ghost"]}
          >
            {option.label}
            {option.count === undefined ? null : <span class="choice-count">{option.count}</span>}
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  );
}
