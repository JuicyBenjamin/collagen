import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { NO_TITLE, type Decision, type Hunk as HunkData, type Unit as UnitData } from "~/data";
import type { DecisionMarks } from "../Hunk";
import { assumedNow } from "~/assumedNow";
import { Masked } from "~/components/Masked";
import { diffNow } from "~/diffNow";
import { animateDetails, holdInPlace } from "~/fold";
import { hostNow } from "~/hostNow";
import { reading, viewed } from "~/viewedNow";
import { wide } from "~/wide";
import { keepEdges, placeDecisions, decisionsOpening } from "~/decisionsPanel";
import { Run } from "./components/Run";
import { Decisions } from "./components/Decisions";
import { DecisionsToggle } from "./components/DecisionsToggle";

/** A unit: what it achieves, a line on what it does, the decisions that
 *  shaped it (each a chip opening it in the column beside the code), then its
 *  code — each change in it shown once, a file's changes under one header,
 *  each decision marked beside the lines it names. The column stays folded
 *  until the reader opens it, from a chip, a mark or its toggle.
 *  A group of repeated uses shows one use, folds the others that match it,
 *  marks them viewed together, and shows a use that differs in full. */
export function Unit(props: {
  unit: UnitData;
  /** for a group of uses: the unit whose change it applies */
  of: UnitData | undefined;
  hunks: ReadonlyMap<string, HunkData>;
  decisions: ReadonlyMap<string, Decision>;
  unitsOf: ReadonlyMap<string, ReadonlyArray<UnitData>>;
  unmatched: Readonly<Record<string, ReadonlyArray<string>>>;
}) {
  const shaped = () =>
    props.unit.decisions
      .map((id) => props.decisions.get(id))
      .filter((decision): decision is Decision => decision !== undefined);
  const files = () => new Set(props.unit.hunks.map((id) => props.hunks.get(id)?.file)).size;
  const changes = (count: number) => (count === 1 ? "1 change" : `${count} changes`);
  // the unit's changes in runs of one file each, in order
  const runs = createMemo(() => {
    const out: Array<Array<HunkData>> = [];
    for (const id of props.unit.hunks) {
      const hunk = props.hunks.get(id);
      if (!hunk) continue;
      const last = out[out.length - 1];
      if (last && last[0]!.file === hunk.file) last.push(hunk);
      else out.push([hunk]);
    }
    return out;
  });
  const unexplained = () => new Set(props.unit.unexplained);
  // a group of uses: the files that match each other, and those that do not;
  // of the matching rest, one with something said on it stays in sight
  const same = () => runs().filter((run) => !props.unit.uses?.differs.includes(run[0]!.file));
  const apart = () => runs().filter((run) => props.unit.uses?.differs.includes(run[0]!.file));
  const talked = () => same().slice(1).filter((run) => hostNow.talkIn(run[0]!.file));
  const folded = () => same().slice(1).filter((run) => !hostNow.talkIn(run[0]!.file));
  const unread = () => same().map((run) => run[0]!.file).filter((file) => viewed.state(file) !== "viewed");
  const markSame = (event: MouseEvent & { currentTarget: HTMLButtonElement }) => {
    // the button goes once all are marked: the line it sits on holds its place
    void holdInPlace(event.currentTarget.parentElement ?? undefined);
    for (const file of unread()) {
      viewed.mark(file, diffNow.commit());
      reading.marked(file);
    }
  };
  /** A group of uses, counted: its files, and those that differ. */
  const usesCount = (differs: ReadonlyArray<string>) => {
    const count = new Set(props.unit.hunks.map((id) => id.slice(0, id.lastIndexOf("#")))).size;
    return `${count === 1 ? "1 use" : `${count} uses`}${differs.length > 0 ? ` · ${differs.length} ${differs.length === 1 ? "differs" : "differ"}` : ""}`;
  };
  // a unit that is a decision names it in its title already: its chips are the others
  const chips = () => shaped().filter((decision) => props.unit.id !== `d-${decision.id}`);
  // is there anything for the column beside it: decisions, forks, or — when
  // that is not all the unit is — changes no decision covers
  const hasDecisions = () =>
    shaped().length > 0 ||
    props.unit.forks.length > 0 ||
    (props.unit.unexplained.length > 0 && props.unit.by !== "unexplained");
  // folded until asked for: the code reads first
  const [open, setOpen] = createSignal(false);
  // every file here marked viewed (and not opened again to read): the reader
  // is done with this unit, so its column folds with its code. It starts as
  // the last file starts folding, so the two close as one.
  createEffect(
    () => {
      const files = [...new Set(props.unit.hunks.flatMap((id) => props.hunks.get(id)?.file ?? []))];
      return files.length > 0 && files.every((file) => reading.folded(file) || reading.folding(file));
    },
    (done) => {
      if (done) setOpen(false);
    },
  );
  /** Open the column on these decisions: the first in sight, each flashed. */
  const show = (decisions: ReadonlyArray<string>) => {
    // folded: open it first, then go there once it has opened
    const wait = open() ? 0 : decisionsOpening();
    setOpen(true);
    setTimeout(() => {
      decisions.forEach((decision, index) => {
        const at = document.getElementById(`decisions-${props.unit.id}-${decision}`);
        if (!at) return;
        if (index === 0) at.scrollIntoView({ block: "nearest", behavior: "smooth" });
        at.classList.remove("flash");
        void at.offsetWidth;
        at.classList.add("flash");
      });
    }, wait);
  };
  const marks = (): DecisionMarks => ({
    marks: props.unit.marks,
    title: (decision) => props.decisions.get(decision)?.title ?? NO_TITLE,
    open: show,
  });
  // the decisions' panel, placed as it is at first and moved on every change after
  let panel: HTMLElement | undefined;
  let inner: HTMLElement | undefined;
  let placed = false;
  createEffect(
    () => [open(), wide()] as const,
    ([isOpen, isWide]) => {
      if (!panel || !inner) return;
      void placeDecisions(panel, inner, isOpen, isWide, !placed);
      placed = true;
    },
  );
  return (
    <section
      class={["decision", "unit", { unexplained: props.unit.by === "unexplained" }]}
      id={props.unit.id}
    >
      <div class="unit-head">
        <div class="decision-head">
          <h2>{props.unit.title}</h2>
          <Show when={props.unit.what}>
            <p class="decision-what">{props.unit.what}</p>
          </Show>
          <Show when={props.of}>
            {(of) => (
              <p class="uses-of">
                Uses of <a href={`#${of().id}`}>{of().title}</a>
              </p>
            )}
          </Show>
          <Show when={chips().length > 0}>
            <p class="unit-decisions">
              <span class="who">Decisions</span>
              <For each={chips()}>
                {(decision) => (
                  <button
                    type="button"
                    class={[
                      "chip",
                      {
                        untitled: !decision.title,
                        assumed: assumedNow.isGuess(decision),
                        wrong: decision.verdict === "wrong",
                      },
                    ]}
                    onClick={() => show([decision.id])}
                    title={
                      assumedNow.isGuess(decision)
                        ? "an assumption — inferred, not told"
                        : decision.verdict === "wrong"
                          ? "a wrong guess, its author says"
                          : undefined
                    }
                  >
                    {decision.title ?? NO_TITLE}
                  </button>
                )}
              </For>
            </p>
          </Show>
          <Show
            when={props.unit.uses}
            fallback={
              <p class="unit-size">
                {changes(props.unit.hunks.length)} in {files() === 1 ? "1 file" : `${files()} files`}
              </p>
            }
          >
            {(uses) => (
              <p class="unit-size">
                {usesCount(uses().differs)}
                <Show when={unread().length > 0}>
                  <button type="button" class="btn btn-xs mark-uses" onClick={markSame}>
                    Mark {unread().length} viewed
                  </button>
                </Show>
              </p>
            )}
          </Show>
        </div>
        {/* a narrow window unfolds the column under the head: its toggle is here */}
        <Show when={hasDecisions()}>
          <DecisionsToggle
            open={open()}
            onToggle={() => setOpen(!open())}
            controls={`decisions-${props.unit.id}`}
            class="head-toggle"
            label
          />
        </Show>
      </div>
      <div class="unit-body">
        <div class="decision-main">
          {/* one card per file: its changes in this unit together, so its header
              stays at the top of the window through all of them */}
          <Show when={props.unit.uses} fallback={<For each={runs()}>{(run) => <Run run={run} hunks={props.hunks} unexplained={unexplained()} marks={marks()} />}</For>}>
            {/* one use read, the matching rest folded under it, a use that
                differs shown whole — a wrong grouping must not hide it */}
            <Show when={same()[0]}>{(first) => <Run run={first()} hunks={props.hunks} unexplained={unexplained()} marks={marks()} />}</Show>
            <For each={talked()}>{(run) => <Run run={run} hunks={props.hunks} unexplained={unexplained()} marks={marks()} />}</For>
            <Show when={folded().length > 0}>
              <details class="uses-rest" ref={animateDetails}>
                <summary>{folded().length} more, the same</summary>
                <div>
                  <For each={folded()}>{(run) => <Run run={run} hunks={props.hunks} unexplained={unexplained()} marks={marks()} />}</For>
                </div>
              </details>
            </Show>
            <For each={apart()}>
              {(run) => (
                <>
                  <p class="differs">Differs from the rest</p>
                  <Run run={run} hunks={props.hunks} unexplained={unexplained()} marks={marks()} />
                </>
              )}
            </For>
          </Show>
        </div>
        {/* a wide window keeps the column in a rail beside the code: its toggle
            on top, sticking with it down the unit, so it can be folded or
            opened from anywhere in a long one */}
        <Show when={hasDecisions()}>
          <div class="decisions-rail">
            <DecisionsToggle
              open={open()}
              onToggle={() => setOpen(!open())}
              controls={`decisions-${props.unit.id}`}
              class="rail-toggle"
            />
            <aside
              class="decisions-panel"
              id={`decisions-${props.unit.id}`}
              ref={(element) => {
                panel = element;
                keepEdges(element);
              }}
              aria-label="Decisions"
            >
              <div class="decisions" ref={(element) => (inner = element)}>
                <Decisions
                  unit={props.unit}
                  decisions={shaped()}
                  unitsOf={props.unitsOf}
                  unmatched={props.unmatched}
                />
              </div>
            </aside>
          </div>
        </Show>
      </div>
    </section>
  );
}

const CODE_SHAPES = [
  "export function readTheRows(page) {",
  "  const rows = page.rows;",
  "  return rows.map(toRow);",
  "}",
  "",
  "const toRow = (row) => ({",
  "  id: row.id,",
  "  name: row.name.trim(),",
  "});",
] as const;
/** Code lines: about a screen of them, as most units' first file runs. */
const CODE_LINES = Array.from(
  { length: 20 },
  (_, index) => CODE_SHAPES[index % CODE_SHAPES.length]!,
);

/** A unit before the diff is read: its title and lines, a decision's chip, a
 *  card of code with its file's header, and beside it the column's toggle. */
Unit.Skeleton = function Skeleton() {
  return (
    <div class="sk" role="status" aria-busy="true" aria-label="Reading the code">
      <section class="decision unit">
        <div class="unit-head">
          <div class="decision-head">
            <h2>
              <Masked>What the change does first</Masked>
            </h2>
            <p class="decision-what">
              <Masked>the code that together achieves it</Masked>
            </p>
            <p class="unit-decisions">
              <span class="who">Decisions</span>
              <span class="chip">
                <Masked>the decision behind it</Masked>
              </span>
            </p>
            <p class="unit-size">
              <Masked>4 changes in 2 files</Masked>
            </p>
          </div>
        </div>
        <div class="unit-body">
          <div class="decision-main">
            <div class="hunk-group">
              <div class="hunk">
                <div class="file">
                  <span class="head path">
                    <Masked>src/the/file.ts</Masked>
                  </span>
                  <span class="file-side">
                    <span class="btn btn-xs sk-button">
                      <Masked>Whole file</Masked>
                    </span>
                    <span class="mark-viewed">
                      <Masked>Viewed</Masked>
                    </span>
                  </span>
                </div>
                <table>
                  <tbody>
                    <For each={CODE_LINES}>
                      {(line, row) => (
                        <tr>
                          <td class="n">
                            <Masked>{String(row() + 1)}</Masked>
                          </td>
                          <td class="t">{line ? <Masked>{line}</Masked> : " "}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          {/* the column beside the code, folded: its toggle alone */}
          <div class="decisions-rail">
            <span class="decisions-toggle rail-toggle sk-button">
              <span class="sk-icon" />
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};
