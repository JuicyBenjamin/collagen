import { For, Show } from "solid-js";
import type { CodeSpan, PictureBox, PictureLine } from "~/picture";
import { Appear } from "~/components/Appear";
import { Drawing } from "../../../../Design/components/Drawing";
import { readCode, readDecision } from "../read";

/** A file's lines as a reader reads them: "2, 4–5". */
const linesOf = (span: CodeSpan) => span.lines.map((lines) => (lines.from === lines.to ? `${lines.from}` : `${lines.from}–${lines.to}`)).join(", ");

/** The names one box takes from another, each once. */
const namesOf = (line: PictureLine) => [...new Set(line.links.flatMap((link) => link.names))].join(", ");

/** The picked box beside the diagram: its spot drawn large, what it is
 *  called — a step to it in the Decisions tab — what was done, its code,
 *  each file a step to its changes, and the boxes it uses and that use it,
 *  with the names passed, each picking that box. */
export function Beside(props: { box: PictureBox; lines: ReadonlyArray<PictureLine>; boxes: ReadonlyMap<string, PictureBox>; label: (file: string) => string; onPick: (id: string) => void }) {
  const uses = () => props.lines.filter((line) => line.from === props.box.id);
  const usedBy = () => props.lines.filter((line) => line.to === props.box.id);
  const listed = (lines: ReadonlyArray<PictureLine>, end: (line: PictureLine) => string) => (
    <ul class="menu menu-sm connections-list">
      <For each={lines}>
        {(line) => (
          <li>
            <button type="button" onClick={() => props.onPick(end(line))}>
              <span>{props.boxes.get(end(line))?.title}</span>
              <Show when={namesOf(line)}>{(names) => <code class="connections-names">{names()}</code>}</Show>
            </button>
          </li>
        )}
      </For>
    </ul>
  );
  return (
    <aside class="diagram-connections" aria-label="Picked">
      {/* keyed by the box: two boxes on one frame are one page, which would not load again to be cut anew */}
      <Appear when={props.box.spot}>
        {(spot) => (
          <Show when={props.box.id} keyed>
            {(_id) => <Drawing drawn={spot().drawn} path={spot().path} />}
          </Show>
        )}
      </Appear>
      <div class="connections-head">
        <button type="button" class="link link-hover connections-file" onClick={() => readDecision(props.box.id)}>
          {props.box.title}
        </button>
        <Show when={props.box.spot}>
          {(spot) => (
            <a class="link connections-canvas" href={spot().path}>
              canvas
            </a>
          )}
        </Show>
      </div>
      <p class="connections-what">{props.box.what}</p>
      <p class="nav-title">Code</p>
      <ul class="menu menu-sm connections-list">
        <For each={props.box.code}>
          {(span) => (
            <li>
              <button type="button" title={span.file} onClick={() => readCode(span.file)}>
                <span>{props.label(span.file)}</span>
                <Show when={span.lines.length > 0}>
                  <code class="connections-names">{linesOf(span)}</code>
                </Show>
              </button>
            </li>
          )}
        </For>
      </ul>
      <Show when={uses().length > 0}>
        <p class="nav-title">Uses</p>
        {listed(uses(), (line) => line.to)}
      </Show>
      <Show when={usedBy().length > 0}>
        <p class="nav-title">Used by</p>
        {listed(usedBy(), (line) => line.from)}
      </Show>
    </aside>
  );
}
