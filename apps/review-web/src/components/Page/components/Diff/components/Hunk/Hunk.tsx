import { createEffect, createMemo, createSignal, flush, For, onCleanup, Show } from "solid-js";
import { Toggle } from "@ui-sdk/solid/toggle";
import { Choice } from "~/components/Choice";
import type { DecisionMark, DiffLine, Hunk as HunkData, WholeFileResult } from "~/data";
import { diffNow } from "~/diffNow";
import { ticketId } from "~/ticket";
import { wholeFile } from "~/api";
import { hasNewSide, wholeHunk } from "~/whole";
import { enter, foldAway, glideToTop, holdInPlace, markLanded } from "~/fold";
import { highlightHunk } from "~/highlight";
import { markWord, peek, peekAt, pointAt, readyFor, wordAt, wordEnd, type Spot } from "~/intel";
import { ChangedLine, CodeLine } from "~/components/Code";
import { rowsOf, type Row } from "~/inline";
import { Peek } from "./components/Peek";
import { Draft, LineComposer, LineThread, Pending } from "./components/LineThread";
import { Chevron } from "./components/Chevron";
import { FileThread } from "./components/FileThread";
import { Rendered } from "./components/Rendered";
import { isMarkdown, mdView } from "~/mdView";
import { hostNow } from "~/hostNow";
import { chatNow } from "~/chatNow";
import { reading, viewed } from "~/viewedNow";
import { sinceOf } from "~/sinceNow";
import { moved, placeSince } from "~/since";

/** The character a pointer is over, in a line drawn by CodeLine: the text
 *  under the pointer, and where its span starts (data-o). */
function charAt(pointerX: number, pointerY: number): { readonly col: number; readonly node: Node; readonly offset: number } | null {
  const pos = document.caretPositionFromPoint?.(pointerX, pointerY);
  const node = pos?.offsetNode ?? document.caretRangeFromPoint?.(pointerX, pointerY)?.startContainer;
  const offset = pos?.offset ?? document.caretRangeFromPoint?.(pointerX, pointerY)?.startOffset ?? 0;
  const span = node?.parentElement?.closest("[data-o]");
  if (!node || !span) return null;
  return { col: Number(span.getAttribute("data-o")) + offset, node, offset };
}

/** The band between two changes in one file, in words: what is skipped. */
const skippedText = (skip: { readonly lines: number; readonly elsewhere: number } | undefined): string => {
  if (!skip || skip.lines <= 0) return "⋯";
  const lines = `${skip.lines} ${skip.lines === 1 ? "line" : "lines"}`;
  return skip.elsewhere === 0 ? `⋯ ${lines} unchanged` : `⋯ ${lines} — ${skip.elsewhere === 1 ? "a change" : `${skip.elsewhere} changes`} among them under another unit`;
};

/** How far below the window's top a file's header sticks — the decisions' rail
 *  sticks there too, so the two travel together (styles.css says the same). */
const STUCK_AT = 24;

/** A file's header is stuck while it sits where it sticks with its card
 *  running above it: the band above it is covered then, so code scrolling
 *  past does not show through. Checked on every frame the page scrolls or
 *  changes height in, for every header on it — a jump or a fold above lands
 *  on the right answer too. */
const headers = new Set<HTMLElement>();
let pending = false;
const markStuck = () => {
  pending = false;
  for (const header of headers) {
    const top = header.getBoundingClientRect().top;
    const card = header.closest(".hunk-group")?.getBoundingClientRect();
    header.classList.toggle("stuck", card !== undefined && card.top < top - 0.5 && top <= STUCK_AT + 0.5 && card.bottom > 0);
  }
};
if (typeof window !== "undefined") {
  const soon = () => {
    if (!pending) {
      pending = true;
      requestAnimationFrame(markStuck);
    }
  };
  window.addEventListener("scroll", soon, { passive: true });
  window.addEventListener("resize", soon, { passive: true });
  // the page moving under a still window — a file folding or opening above,
  // decisions closing — changes what is stuck without a scroll
  new ResizeObserver(soon).observe(document.body);
}
const watchStuck = (header: HTMLElement) => {
  headers.add(header);
  requestAnimationFrame(markStuck);
  onCleanup(() => headers.delete(header));
};

/** The file as the page's commit has it, line by line — read once per file
 *  and commit, for every band that opens on it. */
const fileAt = new Map<string, Promise<WholeFileResult>>();
const readFile = (file: string, commit: string): Promise<WholeFileResult> => {
  const key = `${commit}:${file}`;
  let got = fileAt.get(key);
  if (!got) {
    got = wholeFile(ticketId, file, commit).catch((error): WholeFileResult => ({ error: String(error) }));
    fileAt.set(key, got);
    // a failure is not kept: the next click asks again
    void got.then((result) => "error" in result && fileAt.delete(key));
  }
  return got;
};

/** A line on screen in a file's card: its number in the new file, and how far
 *  down the window it is. */
type Place = { readonly line: number; readonly y: number };

/** Where the reader is in a card: its first numbered line not under the
 *  card's header (which sticks over what scrolls past it). */
const placeIn = (card: Element): Place | null => {
  const below = Math.max(0, card.querySelector(".file")?.getBoundingClientRect().bottom ?? 0);
  for (const row of card.querySelectorAll<HTMLElement>("tr[data-new]")) {
    const rect = row.getBoundingClientRect();
    if (rect.bottom > below) return { line: Number(row.dataset.new), y: rect.top };
  }
  return null;
};

/** Once the card is drawn again, its line `at.line` — or the shown line nearest
 *  it — is put back where that line was on screen. */
const keepPlace = (card: Element, at: Place) =>
  requestAnimationFrame(() => {
    let best: HTMLElement | null = null;
    let off = Infinity;
    for (const row of card.querySelectorAll<HTMLElement>("tr[data-new]")) {
      const distance = Math.abs(Number(row.dataset.new) - at.line);
      if (distance < off) [best, off] = [row, distance];
    }
    // at once: the page's smooth scrolling is for the reader's jumps, not for holding a place
    if (best) window.scrollBy({ top: best.getBoundingClientRect().top - at.y, behavior: "instant" });
  });

/** A file's changes in one unit, read whole on the reader's word: one view
 *  for the card, opened from any of its changes and shown in their place —
 *  never beside them — with the line read before at the same spot on screen. */
export function wholeRun(run: ReadonlyArray<HunkData>) {
  const first = run[0]!;
  const [read, setRead] = createSignal<WholeFileResult | "loading" | null>(null);
  const [open, setOpen] = createSignal(false);
  // the change it was opened from: a failure is said there
  const [asked, setAsked] = createSignal<string | null>(null);
  const shown = createMemo((): HunkData | null => {
    const result = read();
    return open() && result && result !== "loading" && "lines" in result ? wholeHunk(first, result.lines, diffNow.addedIn(first.file), diffNow.removedIn(first.file)) : null;
  });
  return {
    count: run.length,
    /** some of the file is left on the branch to read (not a deleted file) */
    readable: run.some(hasNewSide),
    shown,
    loading: () => open() && read() === "loading",
    asked,
    failed: () => {
      const result = read();
      return open() && result && result !== "loading" && "error" in result ? result.error : null;
    },
    show: async (by: string, card: Element | null, at: Place | null) => {
      setAsked(by);
      setOpen(true);
      // asked once; asked again only after it failed
      const result = read();
      if (result === null || (result !== "loading" && "error" in result)) {
        setRead("loading");
        const commit = diffNow.commit();
        setRead(commit ? await readFile(first.file, commit) : { error: "the page does not know which commit its diff is" });
      }
      if (open() && card && at) keepPlace(card, at);
    },
    hide: (card: Element | null) => {
      const at = card && placeIn(card);
      setOpen(false);
      if (card && at) keepPlace(card, at);
    },
  };
}
export type WholeRun = ReturnType<typeof wholeRun>;

/** The decisions beside a unit's lines, and what a click on one does: each
 *  a bar beside the lines it names; clicked, it opens them in the column. */
export interface DecisionMarks {
  readonly marks: ReadonlyArray<DecisionMark>;
  readonly title: (decision: string) => string;
  readonly open: (decisions: ReadonlyArray<string>) => void;
}

/** One hunk: file and header, then its code (Lines). Its header offers the
 *  file whole, and a mark as viewed. A file marked as viewed folds here and
 *  wherever else it shows; once it moves, this hunk shows only what changed
 *  in it since the commit it was viewed at — or, where nothing did, stays
 *  folded — and the whole change against the base is a click away. */
export function Hunk(props: {
  hunk: HunkData;
  /** the file whole, for every change of it in the card */
  whole: WholeRun;
  /** a later change in the same file of the same unit: no header of its own,
   *  the file's is the one above it */
  continued?: boolean;
  /** what the diff skips between the change above and this one: lines, and
   *  changes among them shown under another unit */
  skipped?: { readonly lines: number; readonly elsewhere: number };
  /** no decision covers this change — worth a question to the author */
  unexplained?: boolean;
  /** the decisions beside its lines */
  marks?: DecisionMarks;
}) {
  // the lines the band above this change hides, shown on the reader's click:
  // unchanged lines of the file, numbered on both sides
  const [gap, setGap] = createSignal<HunkData | "loading" | { readonly error: string } | null>(null);
  const expandable = () => props.continued === true && (props.skipped?.lines ?? 0) > 0 && props.skipped?.elsewhere === 0 && diffNow.canReadWhole();
  const toggleGap = async () => {
    if (gap() !== null && gap() !== "loading") return setGap(null);
    const at = diffNow.commit();
    const skippedLines = props.skipped?.lines ?? 0;
    if (!at || skippedLines <= 0) return;
    setGap("loading");
    const result = await readFile(props.hunk.file, at);
    if ("error" in result) return setGap({ error: result.error });
    const from = props.hunk.newStart - skippedLines;
    // old and new numbers stay this far apart between the two changes
    const pair = props.hunk.lines.find((line) => line.old !== undefined && line.new !== undefined);
    const shift = pair ? pair.old! - pair.new! : 0;
    setGap({
      id: `${props.hunk.id}~gap`,
      file: props.hunk.file,
      header: "",
      newStart: from,
      newLines: skippedLines,
      lines: result.lines.slice(from - 1, from - 1 + skippedLines).map((text, index) => ({ kind: " " as const, text, old: from + index + shift, new: from + index })),
    });
  };
  const gapFailed = () => {
    const current = gap();
    return current !== null && current !== "loading" && "error" in current ? current.error : null;
  };
  const gapShown = () => {
    const current = gap();
    return current !== null && current !== "loading" && "lines" in current ? current : null;
  };
  let head: HTMLDivElement | undefined;
  let box: HTMLDivElement | undefined;
  const wholeShown = () => (props.continued ? null : props.whole.shown());
  const failed = () => (props.whole.asked() === props.hunk.id ? props.whole.failed() : null);
  const card = () => head?.closest(".hunk-group") ?? null;
  // the whole file, opened where the reader is: from the file's header, at
  // the line under it; from a later change, at that change
  const toggleWhole = () => {
    if (props.whole.shown() !== null || props.whole.loading()) return props.whole.hide(card());
    const row = props.continued ? box?.querySelector<HTMLElement>("tr[data-new]") : null;
    const group = card();
    void props.whole.show(props.hunk.id, group, row ? { line: Number(row.dataset.new), y: row.getBoundingClientRect().top } : group && placeIn(group));
  };
  // comments waiting on the reader here: the lines stay in sight, threads and all
  const waiting = () => hostNow.waitingIn(props.hunk.file);
  // folding, the comments waiting here go with it to under its header, in
  // the order it lists them there; none when one of them is not on a line
  // the card shows, and the list opens in as it is drawn instead
  let landed = false;
  const carried = (group: Element | null): ReadonlyArray<HTMLElement> => {
    const { pending, drafts } = hostNow.waitingOn(props.hunk.file);
    const found = [...pending.map((comment) => `pending-${comment.id}`), ...drafts.map((draft) => `draft-${draft.id}`)].map((id) => group?.querySelector<HTMLElement>(`#${CSS.escape(id)}`) ?? null);
    landed = found.length > 0 && found.every((element) => element !== null);
    return landed ? (found as ReadonlyArray<HTMLElement>) : [];
  };
  // a Markdown file reads rendered, unless the reader turned it to raw
  const asDocument = () => isMarkdown(props.hunk.file) && diffNow.canReadWhole() && props.whole.readable && !mdView.raw(props.hunk.file) && !waiting();
  const canWhole = () => diffNow.canReadWhole() && props.whole.readable && !folded() && !asDocument();
  // read already: the file folds to its header here and wherever else it shows
  const state = () => viewed.state(props.hunk.file);
  // folded: viewed and not opened again to read; comments waiting in it are listed under its header
  const folded = () => reading.folded(props.hunk.file);

  // moved since it was viewed: what changed from the commit it was viewed at
  // to the branch now, the part of it that falls in this hunk
  const since = createMemo(() => {
    const from = state() === "changed" ? viewed.viewedAt(props.hunk.file) : undefined;
    const to = diffNow.commit();
    return from && to && from !== to ? sinceOf(props.hunk.file, from, to)() : null;
  });
  const mine = createMemo((): ReadonlyArray<HunkData> | null => {
    const result = since();
    return result && result !== "loading" && "hunks" in result ? (placeSince(diffNow.hunksOf(props.hunk.file), result.hunks).get(props.hunk.id) ?? []) : null;
  });
  const sinceFailed = () => {
    const result = since();
    return result && result !== "loading" && "error" in result ? result.error : null;
  };
  const [full, setFull] = createSignal(false);
  // a comment on the file itself being written, under its header
  const [writing, setWriting] = createSignal(false);
  const sinceMode = () => props.whole.shown() === null && !full() && mine() !== null && !waiting();
  const counts = () => moved(mine() ?? []);

  return (
    // the file whole stands in for all its changes here, drawn at the first
    <Show when={!(props.continued && (folded() || props.whole.shown() !== null || asDocument()))}>
    <div class={["hunk", { viewed: folded(), reread: state() === "viewed" && !folded(), continued: props.continued }]}>
      <div class={["file", { continued: props.continued }]} ref={(element) => {
        head = element;
        if (!props.continued) watchStuck(element);
      }}>
        {/* a later change in the file: a band saying how much unchanged code
            lies between it and the one above — the file's header stays above */}
        <Show
          when={props.continued}
          fallback={
            <Show when={state() === "viewed"} fallback={<span class="head path" title={props.hunk.file}><bdi dir="ltr">{props.hunk.file}</bdi></span>}>
              {/* viewed: the chevron opens it again to read, the mark stays */}
              <button type="button" class="head reread-toggle" onClick={async () => {
                  // folding it again closes smoothly, the header held where the reader clicked it; opening it is at once
                  void holdInPlace(head);
                  const settle = folded() ? () => undefined : await foldAway(card(), carried(card()));
                  reading.toggle(props.hunk.file);
                  // drawn folded: the card is its header's size of itself again
                  flush();
                  settle();
                  landed = false;
                }} aria-expanded={folded() ? "false" : "true"} title={folded() ? "Open it again to read — it stays marked as viewed" : "Fold it again"}>
                <Chevron open={!folded()} /><span class="path" title={props.hunk.file}><bdi dir="ltr">{props.hunk.file}</bdi></span>
              </button>
            </Show>
          }
        >
          <Show when={expandable()} fallback={<span class="head">{skippedText(props.skipped)}</span>}>
            <button type="button" class="head band-toggle" onClick={() => void toggleGap()} aria-expanded={gapShown() ? "true" : "false"} title={gapShown() ? "Hide these lines again" : "Show the lines between these two changes"}>
              {gap() === "loading" ? "Reading…" : gapShown() ? `⌃ hide ${props.skipped!.lines === 1 ? "this line" : `these ${props.skipped!.lines} lines`}` : `${skippedText(props.skipped)} — show`}
            </button>
          </Show>
        </Show>
        <span class="file-side">
          <Show when={!props.continued && !folded() && hostNow.canComment()}>
            <Toggle class={["btn btn-xs", { "btn-active": writing() }]} pressed={writing()} onPressedChange={setWriting} title="Comment on the file itself, not a line of it">
              Comment
            </Toggle>
          </Show>
          <Show when={mine() !== null && props.whole.shown() === null}>
            <button type="button" class="btn btn-xs" onClick={() => setFull(!full())} title="Switch between what changed since you viewed it and the whole change against the base">
              {full() ? "Since you viewed" : "Whole change"}
            </button>
          </Show>
          <Show when={!props.continued && !folded() && asDocument()}>
            <button type="button" class="btn btn-xs" onClick={() => mdView.toggleWhole(props.hunk.file)} title="The whole file rendered, this diff's changes marked">
              {mdView.whole(props.hunk.file) ? "Just the changes" : "Whole file"}
            </button>
          </Show>
          <Show when={canWhole()}>
            <button type="button" class="btn btn-xs" onClick={toggleWhole} title="The whole file as the branch has it, with this diff's added and removed lines">
              {props.whole.loading() ? "Reading…" : props.whole.shown() !== null ? (props.whole.count > 1 ? "Just the changes" : "Just the change") : "Whole file"}
            </button>
          </Show>
          {/* both ways side by side, next to Viewed: the switch never moves under the pointer */}
          <Show when={!props.continued && isMarkdown(props.hunk.file) && diffNow.canReadWhole() && props.whole.readable && !folded()}>
            <Choice
              label="How this file reads"
              size="xs"
              value={asDocument() ? "rendered" : "raw"}
              onChange={(reads) => (reads === "rendered") === mdView.raw(props.hunk.file) && mdView.toggle(props.hunk.file)}
              options={[
                { value: "rendered", label: "Rendered", title: "The file as it reads: what this diff adds and takes out" },
                { value: "raw", label: "Raw", title: "The file's lines as written, with this diff's changes" },
              ]}
            />
          </Show>
          <Show when={!props.continued}>
          <label class={["mark-viewed", { changed: state() === "changed" }]} title="Fold this file everywhere on the page, as read; it opens again if its changes move, showing what moved">
            <input
              type="checkbox"
              class="checkbox checkbox-primary checkbox-xs"
              checked={state() === "viewed"}
              onChange={async () => {
                // marking it folds it up into its header, which comes to the
                // window's top, ticked, the next file rising in under it —
                // the closing is what the reader sees (and the unit's decisions,
                // when this was its last file, closes with it); unmarking
                // holds the header where it was clicked
                const marking = state() !== "viewed";
                const group = card();
                void (marking ? glideToTop(head) : holdInPlace(head));
                let settle: () => void = () => undefined;
                if (marking && !reading.folded(props.hunk.file)) {
                  reading.foldsNow(props.hunk.file, true);
                  settle = await foldAway(group, carried(group));
                }
                viewed.toggle(props.hunk.file, diffNow.commit());
                reading.marked(props.hunk.file);
                reading.foldsNow(props.hunk.file, false);
                // drawn folded: the card is its header's size of itself again,
                // and the header settles into its new state as one beat
                flush();
                settle();
                landed = false;
                markLanded(head, marking);
              }}
            />
            {state() === "changed" ? "Changed since viewed" : "Viewed"}
          </label>
          </Show>
        </span>
      </div>
      {/* folded, the comments waiting on the reader in it stay in sight under its header */}
      <Show when={!props.continued && folded() && waiting()}>
        <div class="hunk-body">
          <div class="code">
            <div class="thread" ref={(element) => (landed ? (landed = false) : enter(element))}>
              <For each={hostNow.waitingOn(props.hunk.file).pending}>{(pending) => <Pending comment={pending} codeOf={() => null} />}</For>
              <For each={hostNow.waitingOn(props.hunk.file).drafts}>{(draft) => <Draft draft={draft} codeOf={() => null} />}</For>
            </div>
          </div>
        </div>
      </Show>
      {/* what is said about the file itself, at its top; it folds away with the file */}
      <Show when={!props.continued && !folded()}>
        <div class="hunk-body">
          <FileThread file={props.hunk.file} writing={writing()} onClose={() => setWriting(false)} />
        </div>
      </Show>
      <Show when={!folded() && asDocument()}>
        <div class="hunk-body">
          <Rendered file={props.hunk.file} whole={mdView.whole(props.hunk.file)} read={() => {
            const commit = diffNow.commit();
            return commit ? readFile(props.hunk.file, commit) : Promise.resolve({ error: "the page does not know which commit its diff is" });
          }} />
        </div>
      </Show>
      <Show when={!folded() && !asDocument()}>
        <div class="hunk-body">
        <Show when={gapFailed()}>{(reason) => <p class="whole-failed">Could not read the lines between: {reason()}</p>}</Show>
        <Show when={gapShown()}>
          {(expanded) => (
            <div class="code gap">
              <Lines hunk={expanded()} threads="new" />
            </div>
          )}
        </Show>
        <Show when={props.unexplained}>
          <p class="hunk-note">No decision covers this change.</p>
        </Show>
        <Show when={failed()}>{(reason) => <p class="whole-failed">Could not read the whole file: {reason()}</p>}</Show>
        <Show when={sinceFailed()}>{(reason) => <p class="whole-failed">Could not show what changed since you viewed it: {reason()} Showing the whole change.</p>}</Show>
        <Show
          when={sinceMode()}
          fallback={
            <div class="code" ref={box}>
              {/* comments on the pull request sit under their lines; a line of
                  the diff itself takes a new one (the whole file's other lines
                  are not in the pull request's diff) */}
              {/* the decisions' marks stand on the change as the diff has it, not on the whole file */}
              <Lines hunk={wholeShown() ?? props.hunk} threads={wholeShown() === null ? "all" : "new"} talk={wholeShown() === null} {...(wholeShown() === null && props.marks ? { marks: props.marks } : {})} />
            </div>
          }
        >
          <Show when={(mine() ?? []).length > 0} fallback={<p class="since-none">Unchanged since you viewed it.</p>}>
            <p class="since-note">
              Since you viewed it: <span class="since-add">+{counts().added}</span> <span class="since-del">−{counts().removed}</span>
            </p>
            <For each={mine() ?? []}>
              {(hunk) => (
                <div class="code since">
                  <Lines hunk={hunk} />
                </div>
              )}
            </For>
          </Show>
        </Show>
        </div>
      </Show>
    </div>
    </Show>
  );
}

/** A hunk's lines with old and new numbers, each line's code coloured by
 *  TanStack Highlight as spans of its own — never set as HTML. On a file a
 *  language server reads (once it is installed), a word on an added or
 *  unchanged line answers to the pointer: rest on it for its type, click it
 *  to peek where it is declared (removed lines are not the branch's, not
 *  asked). A line changed in place is one row, its removed and added words
 *  marked (inline.ts). */
export function Lines(props: {
  hunk: HunkData;
  /** the pull request's line comments to show under their lines: all, the
   *  new file's only (the whole file: its old numbers are not the diff's),
   *  or none (what moved since you viewed: numbered against that commit) */
  threads?: "all" | "new" | "none";
  /** a line's + (on hover) opens a comment on it, or on a block dragged out from it */
  talk?: boolean;
  /** with talk: the lines that take one — those of the pull request's diff (all, unless said) */
  talkOn?: (line: DiffLine) => boolean;
  /** the decisions beside its lines */
  marks?: DecisionMarks;
}) {
  const spans = createMemo(() => highlightHunk(props.hunk));
  // the rows drawn; a pick and a peek are by row, never by line
  const rows = createMemo(() => rowsOf(props.hunk.lines));
  const asks = () => readyFor(props.hunk.file);

  /** The word under the pointer on this line, as a spot in the branch, and
   *  the range of text it covers (to mark it). */
  const wordUnder = (line: DiffLine, event: MouseEvent): { spot: Spot; range: Range | null } | null => {
    if (!asks() || line.new === undefined) return null;
    const at = charAt(event.clientX, event.clientY);
    const start = at === null ? null : wordAt(line.text, at.col);
    if (at === null || start === null) return null;
    const length = at.node.textContent?.length ?? 0;
    const range = document.createRange();
    range.setStart(at.node, Math.max(0, at.offset - (at.col - start)));
    range.setEnd(at.node, Math.min(length, at.offset + (wordEnd(line.text, start) - at.col)));
    return { spot: { file: props.hunk.file, line: line.new, col: start }, range };
  };
  const spotAt = (line: DiffLine, event: MouseEvent): Spot | null => wordUnder(line, event)?.spot ?? null;

  /** Where on the pull request's diff a line is: a removed line on the old
   *  side by its old number, any other on the new side by its new one. */
  const sideOf = (line: DiffLine): { readonly side: "LEFT" | "RIGHT"; readonly line: number } | null =>
    line.kind === "-" ? (line.old !== undefined ? { side: "LEFT", line: line.old } : null) : line.new !== undefined ? { side: "RIGHT", line: line.new } : null;
  const threadOf = (line: DiffLine | undefined) => {
    const at = line && sideOf(line);
    const which = props.threads ?? "none";
    return at && (which === "all" || (which === "new" && at.side === "RIGHT")) ? at : null;
  };
  const talks = () => props.talk === true && hostNow.canComment();
  // the lines picked for a comment in this hunk, first to last, while picked here
  const picked = createMemo(() => {
    const pick = hostNow.pick();
    return pick && pick.hunk === props.hunk.id ? { first: Math.min(pick.anchor, pick.focus), last: Math.max(pick.anchor, pick.focus), for: pick.for } : null;
  });
  /** The picked block's lines: where they start and end, and each as the diff shows it. */
  const linesOf = (block: { readonly first: number; readonly last: number }) => {
    const from = sideOf(rows()[block.first]!.line);
    const to = sideOf(rows()[block.last]!.line);
    if (!from || !to) return null;
    // a changed row stands for its added line
    const lines = rows().slice(block.first, block.last + 1).map((row) => row.line);
    return {
      from: { side: from.side, line: from.line },
      to: { side: to.side, line: to.line },
      lines,
      // as the diff shows them, each after its sign: what the reader's AI is asked about
      code: lines.map((line) => (line.kind === "+" || line.kind === "-" ? line.kind : " ") + line.text).join("\n"),
    };
  };
  // lines picked for the reader's AI go straight to the chat once the drag is over: no comment box
  createEffect(
    () => {
      const block = picked();
      return block?.for === "ai" && !hostNow.dragging() ? linesOf(block) : null;
    },
    (asked) => {
      if (!asked) return;
      hostNow.clearPick();
      chatNow.askAbout({ file: props.hunk.file, from: asked.from, to: asked.to, text: asked.code });
    },
  );
  const inPick = (index: number) => {
    const block = picked();
    return block !== null && index >= block.first && index <= block.last;
  };
  /** The composer for the pick, under its last line once the drag is over. */
  const composerAt = (index: number) => {
    const block = picked();
    if (!block || block.for !== "comment" || block.last !== index || hostNow.dragging()) return null;
    const chosen = linesOf(block);
    if (!chosen) return null;
    return { from: chosen.from, to: chosen.to, suggestable: chosen.lines.every((line) => line.kind !== "-") ? chosen.lines.map((line) => line.text) : null, code: chosen.code };
  };
  /** The new file's lines from `from` to `to`, as this hunk shows them — what a suggestion replaces. */
  const codeOf = (from: number, to: number): ReadonlyArray<string> | null => {
    const got = props.hunk.lines.filter((line) => line.kind !== "-" && line.new !== undefined && line.new >= from && line.new <= to);
    return got.length === to - from + 1 ? got.map((line) => line.text) : null;
  };
  /** The decisions beside a row: those naming its line, or the removed line drawn in it. */
  const marksAt = (row: Row): ReadonlyArray<string> => {
    const at = [row.index, ...(row.was ? [row.was.index] : [])];
    const named = (props.marks?.marks ?? []).filter((mark) => mark.hunk === props.hunk.id && at.some((index) => mark.from <= index && index <= mark.to));
    return [...new Set(named.map((mark) => mark.decision))];
  };

  return (
    <table data-file={props.hunk.file}>
      <tbody>
        <For each={rows()}>
          {(row, index) => {
            const line = row.line;
            return (
            <>
              <tr class={{ add: line.kind === "+" && !row.was && !row.carries, del: line.kind === "-", changed: row.was !== undefined || row.carries === true, picked: inPick(index()) }} data-code="" data-old={line.old} data-new={line.new} onMouseEnter={() => hostNow.dragTo(props.hunk.id, index())}>
                <Show when={marksAt(row).length > 0 ? marksAt(row) : null} fallback={<td class="n">{row.was?.line.old ?? line.old ?? ""}</td>}>
                  {(decisions) => {
                    const names = () => decisions().map((decision) => props.marks!.title(decision)).join(", ");
                    // one stop for the keyboard per run of marked rows: its first
                    const first = () => index() === 0 || marksAt(rows()[index() - 1]!).join() !== decisions().join();
                    return (
                      <td class="n marked">
                        <button type="button" class="decision-mark" tabindex={first() ? 0 : -1} title={names()} aria-label={names()} onClick={() => props.marks!.open(decisions())}>
                          {row.was?.line.old ?? line.old ?? ""}
                        </button>
                      </td>
                    );
                  }}
                </Show>
                <td class="n">{line.new ?? ""}</td>
                <td
                  class={["t", { asks: asks() && line.new !== undefined }]}
                  onMouseMove={(event) => {
                    const word = wordUnder(line, event);
                    // a word is something to click: say so with the pointer and a mark
                    event.currentTarget.classList.toggle("on-word", word !== null);
                    markWord(word?.range ?? null);
                    pointAt(word?.spot ?? null, event.clientX, event.clientY);
                  }}
                  onMouseLeave={(event) => {
                    event.currentTarget.classList.remove("on-word");
                    markWord(null);
                    pointAt(null, 0, 0);
                  }}
                  onClick={(event) => {
                    // a click that selected text is a selection, not a peek
                    if (getSelection()?.toString()) return;
                    const spot = spotAt(line, event);
                    if (spot) {
                      pointAt(null, 0, 0);
                      peekAt(props.hunk.id, index(), spot);
                    }
                  }}
                >
                  {/* GitHub's +: shown on hover; press and drag down (or shift-click
                      another line's) for a block of lines */}
                  {/* ask the reader's AI about this line — drag, or shift-click another, for several */}
                  <button
                    type="button"
                    class="btn btn-primary btn-xs btn-square add-comment ask-line"
                    title="Ask your AI about this line — drag, or shift-click another line, for several"
                    aria-label="Ask your AI about this line"
                    onMouseDown={(event) => {
                      if (event.button !== 0) return;
                      event.preventDefault();
                      event.stopPropagation();
                      hostNow.startPick(props.hunk.id, index(), event.shiftKey, "ai");
                    }}
                    onClick={(event) => event.stopPropagation()}
                  >
                    ✦
                  </button>
                  <Show when={talks() && (props.talkOn?.(line) ?? true)}>
                    <button
                      type="button"
                      class="btn btn-primary btn-xs btn-square add-comment"
                      title="Comment on this line — drag, or shift-click another line, for several"
                      aria-label="Comment on this line"
                      onMouseDown={(event) => {
                        if (event.button !== 0) return;
                        event.preventDefault();
                        event.stopPropagation();
                        hostNow.startPick(props.hunk.id, index(), event.shiftKey);
                      }}
                      onClick={(event) => event.stopPropagation()}
                    >
                      +
                    </button>
                  </Show>
                  <span class="sign">{row.was || row.carries ? "~" : line.kind === " " ? " " : line.kind}</span>
                  <Show when={row.was} fallback={<CodeLine spans={spans()[row.index] ?? []} />}>
                    {(was) => <ChangedLine segments={was().segments} map={was().map} old={{ text: was().line.text, spans: spans()[was().index] ?? [] }} now={{ text: line.text, spans: spans()[row.index] ?? [] }} />}
                  </Show>
                </td>
              </tr>
              {/* a line that only changed order says so beneath it */}
              <Show when={row.was?.reorder}>
                {(reorder) => (
                  <tr class="reorder-note">
                    <td class="n" />
                    <td class="n" />
                    <td class="t">
                      <span class="reorder-chip">order only</span>
                      <span class="reorder-count">
                        {reorder().moved} moved · nothing added or removed
                      </span>
                    </td>
                  </tr>
                )}
              </Show>
              {/* the removed line's comments too: it is drawn in this row */}
              <Show when={threadOf(row.was?.line)}>{(at) => <LineThread file={props.hunk.file} side={at().side} line={at().line} codeOf={codeOf} />}</Show>
              <Show when={threadOf(line)}>{(at) => <LineThread file={props.hunk.file} side={at().side} line={at().line} codeOf={codeOf} />}</Show>
              <Show when={composerAt(index())}>{(composer) => <LineComposer file={props.hunk.file} from={composer().from} to={composer().to} suggestable={composer().suggestable} code={composer().code} />}</Show>
              <Show when={peek()?.hunk === props.hunk.id && peek()?.index === index() ? peek() : null}>
                {(peeked) => (
                  <tr class="peek-row">
                    <td colspan={3}>
                      <Peek result={peeked().result} />
                    </td>
                  </tr>
                )}
              </Show>
            </>
            );
          }}
        </For>
      </tbody>
    </table>
  );
}
