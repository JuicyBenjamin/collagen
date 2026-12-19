import { For, Show } from "solid-js";
import type { Link } from "~/data";
import type { CodeSpan, Picture, PictureLine, PictureNode } from "~/picture";
import { Appear } from "~/components/Appear";
import { showTab } from "~/testsNow";
import { Drawing } from "../../../../Design/components/Drawing";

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

/** The Decisions tab, at a decision or fork in the road. */
const readDecision = (id: string) => {
  showTab("decisions");
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`point-${id}`)?.scrollIntoView({ block: "center", behavior: "instant" })));
};

/** A file's lines as a reader reads them: "2, 4–5". */
const linesOf = (span: CodeSpan) => span.lines.map((lines) => (lines.from === lines.to ? `${lines.from}` : `${lines.from}–${lines.to}`)).join(", ");

/** The chosen node beside the diagram: a spot drawn large, the decisions
 *  behind it, each a step to its decision, the code that builds it, and
 *  what that code uses and what uses it, with the names each takes from the
 *  other — each a step to that code: what it uses to where that is defined,
 *  what uses it to where it is used. */
export function Connections(props: { node: PictureNode; picture: Picture; label: (file: string) => string; name: (id: string) => string }) {
  const uses = () => props.picture.lines.filter((line) => line.from === props.node.id);
  const usedBy = () => props.picture.lines.filter((line) => line.to === props.node.id);
  const spot = () => (props.node.kind === "spot" ? props.node : null);
  const decisions = () => (props.node.kind === "spot" ? props.node.decisions : props.node.kind === "decision" ? [props.node.decision] : []);
  const code = () => (props.node.kind === "file" ? [] : props.node.code);
  // each line's links, under the node at its other end where that is more than a file
  const listed = (lines: ReadonlyArray<PictureLine>, end: (line: PictureLine) => string, file: (link: Link) => string) => (
    <ul class="menu menu-sm connections-list">
      <For each={lines}>
        {(line) => (
          <>
            <Show when={!end(line).startsWith("file:")}>
              <li class="menu-title">{props.name(end(line))}</li>
            </Show>
            <For each={line.links}>
              {(link) => (
                <li>
                  <button type="button" title={file(link)} onClick={() => readCode(file(link))}>
                    <span>{props.label(file(link))}</span>
                    <Show when={link.names.length > 0}>
                      <code class="connections-names">{link.names.join(", ")}</code>
                    </Show>
                  </button>
                </li>
              )}
            </For>
          </>
        )}
      </For>
    </ul>
  );
  return (
    <aside class="diagram-connections" aria-label="Connections">
      <div class="connections-head">
        <p class="connections-file">{props.node.kind === "file" ? props.node.file : props.name(props.node.id)}</p>
        <Show when={props.node.kind === "file" ? props.node.file : null}>
          {(file) => (
            <button type="button" class="btn btn-xs" onClick={() => readCode(file())}>
              Read
            </button>
          )}
        </Show>
        <Show when={spot()}>
          {(drawn) => (
            <a class="link connections-canvas" href={drawn().spot.path}>
              canvas
            </a>
          )}
        </Show>
      </div>
      {/* keyed by the spot: two spots on one frame are one page, which would not load again to be cut anew */}
      <Appear when={spot()}>
        {(drawn) => (
          <Show when={drawn().id} keyed>
            {(_id) => <Drawing drawn={drawn().spot.drawn} path={drawn().spot.path} />}
          </Show>
        )}
      </Appear>
      <Show when={decisions().length > 0}>
        <p class="nav-title">Decisions</p>
        <ul class="menu menu-sm connections-list">
          <For each={decisions()}>
            {(decision) => (
              <li>
                <button type="button" onClick={() => readDecision(decision.id)}>
                  {decision.title}
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={code().length > 0}>
        <p class="nav-title">Code</p>
        <ul class="menu menu-sm connections-list">
          <For each={code()}>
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
      </Show>
      <Show when={uses().length > 0}>
        <p class="nav-title">Uses</p>
        {listed(uses(), (line) => line.to, (link) => link.to)}
      </Show>
      <Show when={usedBy().length > 0}>
        <p class="nav-title">Used by</p>
        {listed(usedBy(), (line) => line.from, (link) => link.from)}
      </Show>
    </aside>
  );
}
