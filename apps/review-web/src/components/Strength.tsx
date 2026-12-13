import { Show } from "solid-js";
import { Choice } from "./Choice";
import { STRENGTHS, type Strength } from "~/strength";

const hintOf = (strength: Strength) => STRENGTHS.find((option) => option.value === strength)?.hint ?? "";

/** How strongly a comment asks, beside who wrote it. */
export function StrengthMark(props: { strength: Strength | null }) {
  return <Show when={props.strength}>{(strength) => <span class={["strength-mark", strength()]} title={hintOf(strength())}>{strength()}</span>}</Show>;
}

/** Pick how strongly a comment asks — or none, a plain comment: picked
 *  again, a strength is let go. */
export function StrengthPicker(props: { value: Strength | null; onChange: (strength: Strength | null) => void }) {
  return (
    <div class="strengths">
      <Choice
        label="How strongly it asks"
        size="xs"
        value={props.value}
        onChange={props.onChange}
        onClear={() => props.onChange(null)}
        options={STRENGTHS.map((option) => ({ value: option.value, label: option.value, title: option.hint, tone: option.value === "must" ? "error" : option.value === "wish" ? "primary" : "neutral" }))}
      />
    </div>
  );
}
