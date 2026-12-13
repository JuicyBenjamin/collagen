import { For } from "solid-js";
import { Combobox, ComboboxClear, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList } from "@ui-sdk/solid/combobox";
import type { BoardData } from "~/data";

/** Which epic the board is read through: type to find one among many, the
 *  arrows and Enter to pick, × for all tickets again. The epics most open first. */
export function EpicPicker(props: { epics: BoardData["epics"]; chosen: string | null; onChoose: (epic: string | null) => void }) {
  const titleOf = (id: string) => props.epics.find((epic) => epic.id === id)?.title ?? "";
  return (
    <Combobox value={props.chosen} onValueChange={(epic) => props.onChoose(epic)} itemToLabel={titleOf}>
      <div class="board-epic">
        <label class="input input-sm">
          <ComboboxLabel class="label">Epic</ComboboxLabel>
          <ComboboxInput placeholder="All tickets" />
          <ComboboxClear class="btn btn-ghost btn-xs btn-circle" aria-label="All tickets" title="All tickets">
            ×
          </ComboboxClear>
        </label>
      </div>
      <ComboboxContent class="menu board-epic-list">
        <ComboboxEmpty class="board-epic-none">No epic with open tickets by that name</ComboboxEmpty>
        <ComboboxList>
          <For each={props.epics}>
            {(epic) => (
              <ComboboxItem class="board-epic-item" value={epic.id} label={epic.title}>
                <span class="board-epic-title">{epic.title}</span>
                <span class="badge badge-ghost badge-sm">{epic.open} open</span>
              </ComboboxItem>
            )}
          </For>
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
