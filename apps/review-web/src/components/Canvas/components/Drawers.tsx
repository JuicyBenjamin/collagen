import { For } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";

// Whose designs show: a toggle per person with proposals on the canvas, in
// the order their columns stand. One turned off hides their column, to
// work on your own without the others in view.

export interface Shown {
  readonly key: string;
  readonly name: string;
  readonly color: string;
  readonly count: number;
}

export function Drawers(props: { readonly drawers: ReadonlyArray<Shown>; readonly shown: ReadonlyArray<string>; readonly onChange: (shown: ReadonlyArray<string>) => void }): JSX.Element {
  return (
    <ToggleGroup multiple class="canvas-drawers" aria-label="Whose designs" value={[...props.shown]} onValueChange={(shown) => props.onChange(shown as ReadonlyArray<string>)}>
      <For each={props.drawers}>
        {(drawer) => (
          <Toggle value={drawer.key} class="btn btn-sm btn-ghost canvas-drawer" style={{ "--who": drawer.color }}>
            {drawer.name}
            <span class="canvas-drawer-count">{drawer.count}</span>
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  );
}
