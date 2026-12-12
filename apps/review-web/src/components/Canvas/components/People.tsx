import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";

// Everyone on the canvas, once: who is here and whose designs are on it.
// Each is a daisyUI toggle button that shows or hides their column, their
// count beside their name; one with nothing to show is disabled. The dot is
// filled while they are here, a ring while they are away. Their agents
// follow their name.

export interface Person {
  readonly key: string;
  readonly name: string;
  readonly color: string;
  /** their designs on the canvas */
  readonly designs: number;
  readonly here: boolean;
  readonly agents: ReadonlyArray<string>;
}

export function People(props: {
  readonly people: ReadonlyArray<Person>;
  /** whose columns can be turned off: none while a focus runs or one person drew */
  readonly toggles: boolean;
  readonly shown: ReadonlyArray<string>;
  readonly onChange: (shown: ReadonlyArray<string>) => void;
}): JSX.Element {
  const Name = (person: Person) => (
    <>
      {person.name}
      <Show when={person.designs > 0}>
        <span class="canvas-person-count">{person.designs}</span>
      </Show>
      <For each={person.agents}>{(agent) => <span class="badge badge-xs badge-outline">{agent}</span>}</For>
    </>
  );
  return (
    <ToggleGroup multiple class="canvas-people" aria-label="People" value={[...props.shown]} onValueChange={(shown) => props.onChange(shown as ReadonlyArray<string>)}>
      <For each={props.people}>
        {(person) => (
          <Toggle
            value={person.key}
            disabled={!props.toggles || person.designs === 0}
            class={["btn btn-sm btn-ghost canvas-person", { away: !person.here }]}
            style={{ "--who": person.color }}
            title={person.here ? undefined : "Away"}
          >
            {Name(person)}
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  );
}
