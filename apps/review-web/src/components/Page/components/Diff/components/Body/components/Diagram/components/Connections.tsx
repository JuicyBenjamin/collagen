import { For, Show } from "solid-js";
import type { Link } from "~/data";
import { showTab } from "~/testsNow";

/** How long the cards above a file are drawn and take their own height,
 *  moving it, after the page goes there. */
const SETTLING = 1000;

/** The Code tab, at a file's changes: a group of uses folded open to it,
 *  and held there while the cards above it are drawn — until the reader
 *  moves the page themselves. */
const readCode = (file: string) => {
  showTab("code");
  requestAnimationFrame(() => {
    const card = document.querySelector<HTMLElement>(`.hunk-group[data-file="${CSS.escape(file)}"]`);
    if (!card) return;
    const folded = card.closest("details");
    if (folded && !folded.open) folded.open = true;
    const until = Date.now() + SETTLING;
    let moved = false;
    const stop = () => (moved = true);
    const events = ["wheel", "keydown", "pointerdown", "touchstart"] as const;
    for (const event of events) addEventListener(event, stop, { once: true, passive: true });
    const hold = () => {
      if (!moved) card.scrollIntoView({ block: "start", behavior: "instant" });
      if (!moved && Date.now() < until) requestAnimationFrame(hold);
      else for (const event of events) removeEventListener(event, stop);
    };
    hold();
  });
};

/** The chosen file beside the diagram: what it uses and what uses it, with
 *  the names each takes from the other — each a step to that code: what it
 *  uses to where that is defined, what uses it to where it is used. */
export function Connections(props: { file: string; links: ReadonlyArray<Link>; label: (file: string) => string }) {
  const uses = () => props.links.filter((link) => link.from === props.file);
  const usedBy = () => props.links.filter((link) => link.to === props.file);
  return (
    <aside class="diagram-connections" aria-label="Connections">
      <div class="connections-head">
        <p class="connections-file">{props.file}</p>
        <button type="button" class="btn btn-xs" onClick={() => readCode(props.file)}>
          Read
        </button>
      </div>
      <Show when={uses().length > 0}>
        <p class="nav-title">Uses</p>
        <ul class="menu menu-sm connections-list">
          <For each={uses()}>
            {(link) => (
              <li>
                <button type="button" title={link.to} onClick={() => readCode(link.to)}>
                  <span>{props.label(link.to)}</span>
                  <Show when={link.names.length > 0}>
                    <code class="connections-names">{link.names.join(", ")}</code>
                  </Show>
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={usedBy().length > 0}>
        <p class="nav-title">Used by</p>
        <ul class="menu menu-sm connections-list">
          <For each={usedBy()}>
            {(link) => (
              <li>
                <button type="button" title={link.from} onClick={() => readCode(link.from)}>
                  <span>{props.label(link.from)}</span>
                  <Show when={link.names.length > 0}>
                    <code class="connections-names">{link.names.join(", ")}</code>
                  </Show>
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </aside>
  );
}
