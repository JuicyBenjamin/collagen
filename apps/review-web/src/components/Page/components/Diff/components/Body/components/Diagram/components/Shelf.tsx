import { For, Show } from "solid-js";
import type { LooseFolder } from "~/picture";
import { Fold } from "~/components/Fold";
import { readCode } from "../read";

/** The code files no decision names, folded under the diagram: counted,
 *  and on a click listed by folder, the most files first, each file a step
 *  to its changes. Nothing when every file is in a box. */
export function Shelf(props: { loose: ReadonlyArray<LooseFolder> }) {
  const count = () => props.loose.reduce((sum, folder) => sum + folder.files.length, 0);
  return (
    <Show when={count() > 0}>
      <Fold class="diagram-shelf">
        <Fold.Trigger size="sm">
          No decision <span class="tab-count">{count()}</span>
        </Fold.Trigger>
        <Fold.Panel>
          <div class="diagram-shelf-folders">
            <For each={props.loose}>
              {(folder) => (
                <section>
                  <p class="nav-title">{folder.folder || "/"}</p>
                  <ul class="menu menu-sm connections-list">
                    <For each={folder.files}>
                      {(file) => (
                        <li>
                          <button type="button" title={file} onClick={() => readCode(file)}>
                            {file.slice(folder.folder.length > 0 ? folder.folder.length + 1 : 0)}
                          </button>
                        </li>
                      )}
                    </For>
                  </ul>
                </section>
              )}
            </For>
          </div>
        </Fold.Panel>
      </Fold>
    </Show>
  );
}
