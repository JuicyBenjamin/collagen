import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";

// Everyone on the canvas, once: who is here and whose designs are on it.
// A person with designs is a toggle that shows or hides their column, their
// count beside their name; the dot is filled while they are here, a ring
// while they are away. Their agents follow their name.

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
      <For each={person.agents}>{(agent) => <span class="canvas-agent">{agent}</span>}</For>
    </>
  );
  return (
    <ToggleGroup multiple class="canvas-people" aria-label="People" value={[...props.shown]} onValueChange={(shown) => props.onChange(shown as ReadonlyArray<string>)}>
      <For each={props.people}>
        {(person) => (
          <Show
            when={props.toggles && person.designs > 0}
            fallback={
              <span class={["canvas-person", { away: !person.here }]} style={{ "--who": person.color }}>
                {Name(person)}
              </span>
            }
          >
            <Toggle value={person.key} class={["btn btn-sm btn-ghost canvas-person", { away: !person.here }]} style={{ "--who": person.color }} title={person.here ? undefined : "Away"}>
              {Name(person)}
            </Toggle>
          </Show>
        )}
      </For>
    </ToggleGroup>
  );
}
