import { For } from "solid-js";
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle";
import type { BoardData, BoardKind } from "~/data";

/** The kinds the board can be filtered to, each a toggle with how many
 *  it shows: none on is every kind; some on, only those. */
export function Kinds(props: { kinds: BoardData["kinds"]; chosen: ReadonlyArray<BoardKind>; onChange: (kinds: ReadonlyArray<BoardKind>) => void }) {
  return (
    <ToggleGroup multiple class="board-kinds" aria-label="Kinds" value={[...props.chosen]} onValueChange={(kinds) => props.onChange(kinds as ReadonlyArray<BoardKind>)}>
      <For each={props.kinds}>
        {(kind) => (
          <Toggle value={kind.kind} class={["btn btn-sm btn-soft", { "btn-primary": props.chosen.includes(kind.kind) }]}>
            <span aria-hidden="true">{kind.glyph}</span>
            {kind.label}
            <span class="board-kind-count">{kind.count}</span>
          </Toggle>
        )}
      </For>
    </ToggleGroup>
  );
}
