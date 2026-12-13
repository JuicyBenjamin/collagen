import { Show } from "solid-js";
import { Choice } from "~/components/Choice";

/** Before or after the change, when it changed a machine that was there;
 *  pausing, and playing it from the start. */
export function Controls(props: {
  changed: boolean;
  shown: "now" | "before";
  onShow: (shown: "now" | "before") => void;
  paused: boolean;
  onPause: () => void;
  onReplay: () => void;
}) {
  return (
    <div class="machine-controls">
      <Show when={props.changed}>
        <Choice
          label="Before or after this change"
          value={props.shown}
          onChange={props.onShow}
          options={[
            { value: "before", label: "Before" },
            { value: "now", label: "After" },
          ]}
        />
      </Show>
      <button type="button" class="btn btn-sm" onClick={() => props.onPause()}>
        {props.paused ? "Play" : "Pause"}
      </button>
      <button type="button" class="btn btn-sm" onClick={() => props.onReplay()}>
        Replay
      </button>
    </div>
  );
}
