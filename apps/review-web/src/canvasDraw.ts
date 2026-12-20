import { DEVICES, NOTE_MAX, focusAt, nextLabel, whoseOf, type Focus, type Favorite, type Final, outlineOf, partKey, problemsOf, versionOf, type Box, type CanvasAuthor, type CanvasPart, type Device, type PartMeasure, type Row, type Frame, type FrameMeasure, type FrameStage, type Sticker, type StickerElement, type StickerKind } from "./canvasData";

// Drawing on a canvas and reading it back, the same wherever an AI does it:
// through collagen's MCP tools (cli services/Mcp) or through the canvas
// page's own tools, which a browser's agent calls over WebMCP
// (components/Canvas). Each answers with what happened, or what is wrong
// as text ("no row …"), for its caller to pass on.

/** The most frames one row's flow holds. */
export const MAX_FLOW = 12;
/** The longest page a frame may run to, in canvas units. */
export const MAX_PAGE = 6000;
/** The most HTML or CSS one frame or part holds. */
export const MAX_SOURCE = 200_000;

/** How a frame is written, for whoever draws one. */
export const DRAW_HOW: ReadonlyArray<string> = [
  "A frame is HTML and CSS, the way a web page is: 'html' is the page's body, 'css' its own stylesheet. It is drawn in its device's viewport (desktop 1280×800, tablet 834×1112, mobile 390×844); 'height' makes a page longer than that, the fold marked. 'theme' light or dark sets data-theme on <html> and the colour scheme.",
  "Shared parts: set-part writes a part once (a top bar, a sidebar, a video card, a tab bar), and any frame puts it in with <part name=\"top-bar\"></part>. Attributes on <part> land on a wrapper around it (display: contents), so a part's CSS can vary on them ([data-part=sidebar][selected=history] .history); {{title}} in a part's HTML is the title attribute of the <part> that puts it in, so one card part draws every card (<part name=\"card\" title=\"…\" channel=\"…\"></part>); a <slot></slot> in a part takes what the <part> holds. Every part's CSS applies to every frame on the canvas: a part with only CSS is the canvas's stylesheet. Change a part and every frame using it changes.",
  "Draw the whole frame the way a designer would: its bars, navigation and real-looking content (names, titles, counts), not a few controls. People can also play it, pressing, typing and scrolling in it the way they would the real page: :hover, :focus, :checked, <details> and fields work, so give what can be pressed its states; no scripts run, nothing loads from the network. Inline SVG for icons; data-ph=\"Building a cabin\" on any box draws a picture placeholder with that label (give it a size or aspect-ratio).",
  "Small changes: 'edits' on set-frame and set-part, each { find, replace, in?: \"html\" | \"css\" }, where 'find' is text that occurs exactly once, rather than sending it all again.",
  "A row is its maker's: B1, B2 for Benjamin, K1 for Kristian, each person's down a column of their own. To take from someone else's, propose your own on it (basedOn [\"K1\"]) and put data-from=\"K1\" on each element you took from it, so people see where it came from; you change only your own.",
  "Draw in passes, so people watch it come instead of waiting for all of it: first draw-row with each frame's name and device and no html, which puts up empty, named frames at once; then set-frame one frame at a time with rough: true, its general shapes (the blocks where its bars, navigation, cards and content sit, in their colours, hardly any text), shown blurred; then set-frame it again, or edits, without rough: the detail, and it comes into focus.",
];

export interface SourceEdit {
  readonly find: string;
  readonly replace: string;
  readonly in?: "html" | "css";
}

export interface FrameInput {
  readonly name: string;
  readonly device?: Device;
  readonly theme?: "light" | "dark";
  readonly height?: number;
  readonly html?: string;
  readonly css?: string;
  /** Only its general shapes so far: shown blurred until it is drawn without. */
  readonly rough?: boolean;
}

export interface RowInput {
  readonly title: string;
  readonly note?: string;
  readonly basedOn?: ReadonlyArray<string>;
  readonly frames: ReadonlyArray<FrameInput>;
}

export interface SetFrameInput extends FrameInput {
  /** The row's label. */
  readonly row: string;
  /** Its place in the flow, from 0, for a new frame. */
  readonly position?: number;
  readonly edits?: ReadonlyArray<SourceEdit>;
}

export interface PartInput {
  readonly name: string;
  readonly html?: string;
  readonly css?: string;
  readonly edits?: ReadonlyArray<SourceEdit>;
}

const sameName = (name: string, other: string) => name.trim().toLowerCase() === other.trim().toLowerCase();

const sourceProblem = (value: unknown, what: string): string | null =>
  value === undefined ? null : typeof value !== "string" ? `${what} is not text` : value.length > MAX_SOURCE ? `${what} is longer than ${MAX_SOURCE} characters` : null;

/** A <part> that says name twice: the second is dropped, so {{name}} in the part would say the part's own name. */
const twiceNamed = (html: string) => {
  const tag = /<part\b[^>]*?\bname\s*=[^>]*?\bname\s*=[^>]*>/i.exec(html)?.[0];
  return tag ? `${tag.slice(0, 80)} says name twice: name is the part's — call the other one something else (who="…")` : null;
};

/** HTML and CSS with edits made: each 'find' occurring exactly once. */
export function editSource(source: { readonly html: string; readonly css: string }, edits: ReadonlyArray<SourceEdit>): { html: string; css: string } | string {
  const edited = { ...source };
  for (const [index, edit] of edits.entries()) {
    if (typeof edit.find !== "string" || edit.find === "" || typeof edit.replace !== "string") return `edits[${index}]: needs 'find' and 'replace' text`;
    const occurrences = (place: "html" | "css") => edited[place].split(edit.find).length - 1;
    // without 'in', the one of html and css that holds it: a part with only CSS edits its CSS
    if (!edit.in && occurrences("html") > 0 && occurrences("css") > 0) return `edits[${index}]: its 'find' is in both the html and the css — say which with 'in'`;
    const where = edit.in ?? (occurrences("html") === 0 && occurrences("css") > 0 ? "css" : "html");
    const count = occurrences(where);
    if (count !== 1) return `edits[${index}]: ${count === 0 ? "its 'find' is not in" : `its 'find' is ${count} times in`} the ${where} — make it text that occurs once`;
    edited[where] = edited[where].replace(edit.find, () => edit.replace);
  }
  return edited;
}

/** The parts a frame's HTML puts in, by name. */
export function partsUsed(html: string): ReadonlyArray<string> {
  return [...new Set([...html.matchAll(/<part\b[^>]*?\bname\s*=\s*["']?([^"'\s>]+)/gi)].map((match) => partKey(match[1]!)))];
}

/** Parts a frame puts in that the canvas has not got. */
/** Whether a frame puts a part in, itself or through another part it puts in. */
export function usesPart(html: string, name: string, parts: ReadonlyArray<CanvasPart>): boolean {
  const wanted = partKey(name);
  const seen = new Set<string>();
  const reaches = (source: string): boolean =>
    partsUsed(source).some((used) => {
      if (used === wanted) return true;
      if (seen.has(used)) return false;
      seen.add(used);
      const inner = parts.find((part) => partKey(part.name) === used)?.html;
      return inner !== undefined && reaches(inner);
    });
  return reaches(html);
}

const FROM = /\bdata-from\s*=\s*["']?([^"'\s>]+)/gi;

/** What a page says it took from other rows: the labels its data-from name. */
export const takenFrom = (html: string): ReadonlyArray<string> => [...new Set([...html.matchAll(FROM)].map((match) => match[1]!))];

/** A data-from naming no row: what is wrong with it. */
function fromProblem(html: string | undefined, rows: ReadonlyArray<Row>): string | null {
  const unknown = takenFrom(html ?? "").filter((label) => !rows.some((row) => sameName(row.label, label)));
  return unknown.length === 0 ? null : `data-from="${unknown[0]}": no such row — there are ${rows.map((row) => row.label).join(", ")}`;
}

export const missingParts = (html: string, parts: ReadonlyArray<CanvasPart>) => partsUsed(html).filter((name) => !parts.some((part) => partKey(part.name) === name));

const stageOf = (frame: FrameInput): { stage?: FrameStage } => (!frame.html?.trim() ? { stage: "outline" } : frame.rough === true ? { stage: "rough" } : {});
const pageHeight = (height: number | undefined) => (height ? { height: Math.min(MAX_PAGE, Math.round(height)) } : {});
const ownCss = (css: string | undefined) => (css?.trim() ? { css } : {});

/** A new row and its frames, ready to put on the canvas. */
export function draftRow(input: RowInput, existing: ReadonlyArray<Row>, by: CanvasAuthor, now: Date): { row: Row; frames: ReadonlyArray<Frame> } | string {
  if (!Array.isArray(input.frames) || input.frames.length === 0) return "a row needs at least one frame";
  if (input.frames.length > MAX_FLOW) return `more than ${MAX_FLOW} frames — split the flow over rows`;
  for (const [index, frame] of input.frames.entries()) {
    const problem = sourceProblem(frame.html, "html") ?? sourceProblem(frame.css, "css") ?? (typeof frame.html === "string" ? (twiceNamed(frame.html) ?? fromProblem(frame.html, existing)) : null);
    if (problem) return `frames[${index}] "${frame.name}": ${problem}`;
  }
  const basedOn: Row[] = [];
  for (const label of input.basedOn ?? []) {
    const found = existing.find((each) => sameName(each.label, label));
    if (!found) return `no row "${label}" — there are ${existing.map((each) => each.label).join(", ") || "none"}`;
    basedOn.push(found);
  }
  const row: Row = {
    id: crypto.randomUUID(),
    label: nextLabel(existing, by, now.toISOString()),
    title: String(input.title ?? "").trim() || "Untitled",
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    // by id: a label can change when rows drawn apart meet (canvasView)
    basedOn: basedOn.map((each) => each.id),
    by,
    at: now.toISOString(),
  };
  const frames: Frame[] = input.frames.map((frame, order) => ({
    id: crypto.randomUUID(),
    row: row.id,
    order,
    name: String(frame.name ?? "").trim() || `Frame ${order + 1}`,
    device: frame.device ?? "desktop",
    ...pageHeight(frame.height),
    theme: frame.theme ?? "light",
    // a frame with no html yet is an outline, drawn by set-frame after
    html: frame.html?.trim() ? frame.html : "",
    ...stageOf(frame),
    ...ownCss(frame.css),
    by,
    at: new Date(now.getTime() + order).toISOString(),
  }));
  return { row, frames };
}

/** What drawing a row did, and the next step when it is only outlined. */
export function rowDone(row: Row, frames: ReadonlyArray<Frame>): string {
  const flow = frames.map((frame) => frame.name).join(" → ");
  const outlined = frames.filter((frame) => frame.stage === "outline");
  if (outlined.length === 0) return `drew row ${row.label} "${row.title}": ${flow}`;
  return `${outlined.length === frames.length ? "outlined" : "drew"} row ${row.label} "${row.title}": ${flow}. Next: draw ${outlined.map((frame) => `${row.label}/${frame.name}`).join(", ")} one at a time, rough: true for its shapes, then again without rough for the detail`;
}

/** The rows a new one builds on that its person has said nothing
 *  about on the canvas: what they said in the chat belongs there too, where
 *  everyone sees it and the next row reads it. Empty when they have. */
export function unheard(row: Row, all: ReadonlyArray<Row>, stickers: ReadonlyArray<Sticker>, person: string): string {
  const silent = row.basedOn.flatMap((ref) => {
    const on = all.find((each) => each.id === ref || each.label === ref);
    return on !== undefined && !stickers.some((sticker) => sticker.row === on.id && sticker.by.name === person) ? [on.label] : [];
  });
  if (silent.length === 0) return "";
  return ` Your user has no stickers on ${silent.join(", ")}: what they said about ${silent.length === 1 ? "it" : "them"} in the chat goes on the canvas too, place-sticker in their words on what it is about (the row, a frame or one element on it).`;
}

/** A frame drawn or redrawn on a row, and the frames it moves along
 *  the flow to make room for it. */
export function draftFrame(
  input: SetFrameInput,
  rows: ReadonlyArray<Row>,
  frames: ReadonlyArray<Frame>,
  by: CanvasAuthor,
  now: Date,
): { row: Row; frame: Frame; moved: ReadonlyArray<Frame>; redrawn: boolean } | string {
  const row = rows.find((each) => sameName(each.label, String(input.row ?? "")));
  if (!row) return `no row "${input.row}" — there are ${rows.map((each) => each.label).join(", ") || "none"}`;
  const whose = whoseOf(rows);
  if (whose(row.by) !== whose(by)) return `${row.label} is ${row.by.name}'s: propose your own on it (basedOn ["${row.label}"]), with data-from="${row.label}" on what you take`;
  const flow = frames.filter((frame) => frame.row === row.id);
  const old = flow.find((frame) => sameName(frame.name, String(input.name ?? "")));
  if (!old && flow.length >= MAX_FLOW) return `${row.label} has ${MAX_FLOW} frames already`;
  const problem = sourceProblem(input.html, "html") ?? sourceProblem(input.css, "css");
  if (problem) return problem;
  if (!old && (input.edits?.length ?? 0) > 0) return `no frame "${input.name}" on ${row.label} to edit — its frames: ${flow.map((each) => each.name).join(", ") || "none"}`;
  // a rough's CSS is the rough's: new HTML out of it starts its CSS afresh
  const roughOut = old?.stage === "rough" && input.rough !== true && input.html !== undefined;
  const source = { html: input.html ?? old?.html ?? "", css: input.css ?? (roughOut ? "" : (old?.css ?? "")) };
  const edited = editSource(source, input.edits ?? []);
  if (typeof edited === "string") return edited;
  if (edited.html.trim() === "") return "the frame needs its 'html'";
  const named = twiceNamed(edited.html) ?? fromProblem(edited.html, rows);
  if (named) return named;
  const position = input.position === undefined ? undefined : Math.max(0, Math.min(flow.length, Math.round(input.position)));
  // a new place in the flow moves the frames from there on along by one
  const moved = !old && position !== undefined ? flow.filter((each) => each.order >= position).map((each) => ({ ...each, order: each.order + 1 })) : [];
  const frame: Frame = {
    id: old?.id ?? crypto.randomUUID(),
    row: row.id,
    order: old?.order ?? position ?? Math.max(-1, ...flow.map((each) => each.order)) + 1,
    name: old?.name ?? (String(input.name ?? "").trim() || `Frame ${flow.length + 1}`),
    device: input.device ?? old?.device ?? "desktop",
    ...pageHeight(input.height ?? old?.height),
    theme: input.theme ?? old?.theme ?? "light",
    html: edited.html,
    ...(input.rough === true ? { stage: "rough" as const } : {}),
    ...ownCss(edited.css),
    by,
    at: old?.at ?? now.toISOString(),
  };
  return { row, frame, moved, redrawn: old !== undefined };
}

/** A shared part written or changed. */
export function draftPart(input: PartInput, parts: ReadonlyArray<CanvasPart>, by: CanvasAuthor, now: Date): { part: CanvasPart; changed: boolean } | string {
  const name = String(input.name ?? "").trim();
  if (!/^[a-z][a-z0-9-]*$/i.test(name)) return "a part's name is letters, digits and dashes, starting with a letter (\"top-bar\")";
  const problem = sourceProblem(input.html, "html") ?? sourceProblem(input.css, "css");
  if (problem) return problem;
  const old = parts.find((part) => partKey(part.name) === partKey(name));
  if (!old && (input.edits?.length ?? 0) > 0) return `no part "${name}" to edit — the canvas has ${parts.map((part) => part.name).join(", ") || "none"}`;
  const edited = editSource({ html: input.html ?? old?.html ?? "", css: input.css ?? old?.css ?? "" }, input.edits ?? []);
  if (typeof edited === "string") return edited;
  if (!edited.html.trim() && !edited.css.trim()) return "a part needs its 'html', its 'css', or both";
  const named = twiceNamed(edited.html);
  if (named) return named;
  const part: CanvasPart = {
    id: old ? (old.id ?? partKey(old.name)) : crypto.randomUUID(),
    name: old?.name ?? name,
    ...(edited.html.trim() ? { html: edited.html } : {}),
    ...ownCss(edited.css),
    by,
    at: now.toISOString(),
    since: old?.since ?? old?.at ?? now.toISOString(),
  };
  return { part, changed: old !== undefined };
}

/** The frame a "label/name" reference names ("A/Home"). */
export function findFrame(ref: string, rows: ReadonlyArray<Row>, frames: ReadonlyArray<Frame>): { row: Row; frame: Frame } | string {
  const [label = "", name = ""] = String(ref ?? "")
    .split("/")
    .map((part) => part.trim());
  const row = rows.find((each) => sameName(each.label, label));
  const frame = row && frames.find((each) => each.row === row.id && sameName(each.name, name));
  if (row && frame) return { row, frame };
  const first = rows[0];
  return `no frame "${ref}" — name it as label/frame, like "${first?.label ?? "A"}/${frames.find((each) => each.row === first?.id)?.name ?? "Home"}"`;
}

/** Whether a frame's measure is of the version on the canvas now. */
export const measuredNow = (frame: Frame, parts: ReadonlyArray<CanvasPart>, measure: FrameMeasure | undefined): measure is FrameMeasure => measure !== undefined && measure.version === versionOf(frame, parts);

const missingLine = (frame: Frame, parts: ReadonlyArray<CanvasPart>) => {
  const missing = missingParts(frame.html, parts);
  return missing.length > 0 ? [`  - puts in ${missing.map((name) => `<part ${name}>`).join(", ")}, which the canvas has not got: set-part writes it`] : [];
};

/** How a frame came out, as text: its device, what is wrong, then its
 *  landmarks as they were measured; with 'source', what it is written in. */
export function frameReadback(row: Row, frame: Frame, parts: ReadonlyArray<CanvasPart>, measure: FrameMeasure | undefined, source: boolean, notMeasured: string): string {
  const size = DEVICES[frame.device];
  const head = `${row.label} · ${frame.name}: ${frame.device} ${size.width}×${Math.max(size.height, frame.height ?? 0)}${frame.height ? ` (fold at ${size.height})` : ""}, ${frame.theme}${frame.stage === "rough" ? ", rough" : ""}`;
  if (frame.stage === "outline") return [head, "an outline: set-frame draws it"].join("\n");
  const written = source ? ["html:", frame.html, ...(frame.css ? ["css:", frame.css] : [])] : [];
  if (!measuredNow(frame, parts, measure)) return [head, notMeasured, ...missingLine(frame, parts), ...written].join("\n");
  const problems = [...problemsOf(frame, measure).map((problem) => `  - ${problem}`), ...missingLine(frame, parts)];
  return [head, ...(problems.length === 0 ? ["fits: nothing squeezed, sticking out, clipped or cut off"] : ["wrong:", ...problems]), "as it came out (width×height @x,y in the frame):", ...outlineOf(measure), ...written].join("\n");
}

/** A frame's verdict in one line: fits, or what is wrong. */
export function frameVerdict(row: Row, frame: Frame, parts: ReadonlyArray<CanvasPart>, measure: FrameMeasure | undefined): string {
  if (frame.stage === "outline") return `${row.label} · ${frame.name}: an outline, to draw with set-frame`;
  if (!measuredNow(frame, parts, measure)) return [`${row.label} · ${frame.name}: not measured yet`, ...missingLine(frame, parts)].join("\n");
  const problems = [...problemsOf(frame, measure).map((problem) => `  - ${problem}`), ...missingLine(frame, parts)];
  return problems.length === 0 ? `${row.label} · ${frame.name}: fits` : [`${row.label} · ${frame.name}:`, ...problems].join("\n");
}

/** The row made last: what a person's feedback is about unless they
 *  say otherwise. Theirs, when 'reader' has any, since that is what they build on. */
export function newestRow(rows: ReadonlyArray<Row>, reader?: CanvasAuthor): Row | undefined {
  const whose = whoseOf(rows);
  const theirs = reader ? rows.filter((row) => whose(row.by) === whose(reader)) : [];
  return [...(theirs.length > 0 ? theirs : rows)].sort((left, other) => left.at.localeCompare(other.at)).at(-1);
}

/** The rows a reader sees: everyone's, or while a focus goes on, their own. */
export function seenBy(rows: ReadonlyArray<Row>, reader: CanvasAuthor, focus: Focus | undefined, now: Date): ReadonlyArray<Row> {
  if (!focusAt(focus, now)) return rows;
  const whose = whoseOf(rows);
  return rows.filter((row) => whose(row.by) === whose(reader));
}

const MINUTE = 60_000;

/** How long a focus mode goes on for when no one says: ten minutes. */
export const FOCUS_MINUTES = 10;

/** A focus mode from now, for 'minutes' (1 to 120). */
export const focusFor = (minutes: number | undefined, by: CanvasAuthor, now: Date): Focus => ({
  until: new Date(now.getTime() + Math.max(1, Math.min(120, Math.round(minutes ?? FOCUS_MINUTES))) * MINUTE).toISOString(),
  by: by.name,
});

/** What is left of a focus mode: whole minutes, or seconds in its last one. */
export function focusLeft(focus: Focus, now: Date): string {
  const seconds = Math.max(0, Math.ceil((Date.parse(focus.until) - now.getTime()) / 1000));
  return seconds < 60 ? `${seconds} s left` : `${Math.ceil(seconds / 60)} min left`;
}

/** A focus mode going on, as every page shows it: the same words for everyone. */
export const focusStatus = (focus: Focus, now: Date): string => `Focus mode · others hidden · ${focusLeft(focus, now)} · started by ${focus.by}`;

/** What a focus mode going on means for the reader's AI, in one line. */
export function focusLine(focus: Focus, now: Date): string {
  return `focus mode, ${focusLeft(focus, now)} (started by ${focus.by}): everyone else's rows are hidden on every page, and you read only your user's, until it ends`;
}

/** The favorite a person makes, or takes back with null: one of their own rows, by label. */
export function draftFavorite(label: string | null, rows: ReadonlyArray<Row>, by: CanvasAuthor, now: Date): Favorite | null | string {
  if (label === null) return null;
  const row = rows.find((each) => sameName(each.label, String(label)));
  if (!row) return `no row "${label}" — there are ${rows.map((each) => each.label).join(", ") || "none"}`;
  const whose = whoseOf(rows);
  if (whose(row.by) !== whose(by)) return `${row.label} is ${row.by.name}'s: a favorite is one of your user's own rows`;
  return { row: row.id, by, at: now.toISOString() };
}

export interface ReadOptions {
  /** Every sticker, not only those since the reader's newest row. */
  readonly allStickers?: boolean;
  /** Each person's favorite, by their key (Layout.favorites). */
  readonly favorites?: ReadonlyMap<string, string>;
  /** The row that gets built (finalOf). */
  readonly final?: Final;
  readonly focus?: Focus;
  readonly now?: Date;
}

/** What is on a canvas: its shared parts, then its rows in the order
 *  they were made, each with its frames in flow order, then the stickers put
 *  down since the reader's newest row, on it or on anyone's (what they
 *  upvoted of others' is what they take); the older ones only counted, unless
 *  'allStickers'. While a focus goes on, only the reader's own. */
export function canvasLines(all: ReadonlyArray<Row>, frames: ReadonlyArray<Frame>, parts: ReadonlyArray<CanvasPart>, everyones: ReadonlyArray<Sticker>, reader: CanvasAuthor, options: ReadOptions = {}): ReadonlyArray<string> {
  const now = options.now ?? new Date();
  const focus = focusAt(options.focus, now);
  const rows = seenBy(all, reader, focus, now);
  const stickers = everyones.filter((sticker) => rows.some((row) => row.id === sticker.row));
  const newest = newestRow(rows, reader);
  const shown = options.allStickers || !newest ? stickers : stickers.filter((sticker) => sticker.row === newest.id || sticker.at > newest.at);
  const favored = rows.filter((row) => [...(options.favorites?.values() ?? [])].includes(row.id));
  const older = stickers.length - shown.length;
  const finalRow = rows.find((row) => row.id === options.final?.row);
  const shared = [...parts].sort((left, other) => left.name.localeCompare(other.name));
  return [
    ...(focus ? [focusLine(focus, now)] : []),
    ...(finalRow && options.final ? [`final: ${finalRow.label}, set by ${options.final.by.name}`] : []),
    ...(favored.length > 0 ? [`favorites, side by side: ${favored.map((row) => `${row.label} (${row.by.name})`).join(", ")}`] : []),
    ...(shared.length > 0
      ? [`parts: ${shared.map((part) => `${part.name}${part.html ? "" : " (css)"} (in ${frames.filter((frame) => usesPart(frame.html, part.name, parts)).length} frames)`).join(", ")}`]
      : []),
    ...[...rows]
      .sort((left, other) => left.at.localeCompare(other.at))
      .flatMap((row) => [
        `${row.label} "${row.title}"${row.basedOn.length > 0 ? ` on ${row.basedOn.join(", ")}` : ""}${takesLine(row, frames)}, by ${row.by.agent ? `${row.by.agent} for ${row.by.name}` : row.by.name}${row.note ? ` — ${row.note}` : ""}`,
        `  ${
          frames
            .filter((frame) => frame.row === row.id)
            .sort((left, other) => left.order - other.order)
            .map((frame) => `${frame.name} (${frame.device}${frame.theme === "dark" ? ", dark" : ""}${frame.stage ? `, ${frame.stage}` : ""})`)
            .join(" → ") || "no frames"
        }`,
      ]),
    ...stickerLines(shown, rows, frames, parts),
    ...(older > 0 ? [`${older} older stickers, from before ${newest?.label ?? "the newest"}: asked about since unless your user names another; get-canvas with allStickers reads them`] : []),
  ];
}

/** What a row's frames mark as taken from others: ", takes from K1". */
function takesLine(row: Row, frames: ReadonlyArray<Frame>): string {
  const taken = [...new Set(frames.filter((frame) => frame.row === row.id).flatMap((frame) => takenFrom(frame.html)))];
  return taken.length > 0 ? `, takes from ${taken.join(", ")}` : "";
}

/** A part as it is written, for get-canvas with 'part'. */
export function partSource(part: CanvasPart, frames: ReadonlyArray<Frame>, parts: ReadonlyArray<CanvasPart>): string {
  const using = frames.filter((frame) => usesPart(frame.html, part.name, parts));
  return [`part ${part.name}, in ${using.length} frames`, ...(part.html ? ["html:", part.html] : []), ...(part.css ? ["css:", part.css] : [])].join("\n");
}

/** Where an AI puts a sticker, or which of its person's it takes off: 'on'
 *  a row ("A") or a frame ("A/Home"), and an element of that frame
 *  as the readback names it (its id, a part, how it is written, or its text). */
export interface StickerInput {
  readonly kind?: unknown;
  readonly target?: unknown;
  readonly element?: unknown;
  /** Why it is upvoted or downvoted; a comment's text. Stored on the sticker as `note`. */
  readonly reason?: unknown;
}

/** How a sticker reads to the AI after it: the row and frame it is on, then what it is on. */
export function stickerWhere(sticker: Sticker, rows: ReadonlyArray<Row>, frames: ReadonlyArray<Frame>, parts: ReadonlyArray<CanvasPart>): string | null {
  const row = rows.find((each) => each.id === sticker.row);
  if (!row) return null;
  const frame = sticker.frame === undefined ? undefined : frames.find((each) => each.id === sticker.frame);
  if (sticker.frame !== undefined && !frame) return null;
  const element = sticker.element;
  const what = element ? `${element.name}${element.label ? ` "${element.label}"` : ""}${element.part ? ` in <part ${element.part}>` : ""}` : frame ? "the frame" : "the row";
  const redrawn = frame && sticker.version && sticker.version !== versionOf(frame, parts) ? ", as it was before a redraw" : "";
  return `${row.label}${frame ? ` · ${frame.name}` : ""}: ${what}${redrawn}`;
}

/** The stickers on a canvas, for the AI to build on: one line per place,
 *  who upvoted it and who downvoted it and why, then what people said there, so
 *  where people agree and where they part shows. */
export function stickerLines(stickers: ReadonlyArray<Sticker>, rows: ReadonlyArray<Row>, frames: ReadonlyArray<Frame>, parts: ReadonlyArray<CanvasPart>): ReadonlyArray<string> {
  const places = new Map<string, { readonly where: string; readonly said: Map<StickerKind, Array<{ readonly name: string; readonly note?: string }>> }>();
  for (const sticker of [...stickers].sort((left, other) => left.at.localeCompare(other.at))) {
    const where = stickerWhere(sticker, rows, frames, parts);
    if (!where) continue;
    const key = `${sticker.row}/${sticker.frame ?? ""}/${sticker.element?.path ?? ""}`;
    const place = places.get(key) ?? { where, said: new Map() };
    places.set(key, place);
    const said = place.said.get(sticker.kind) ?? [];
    place.said.set(sticker.kind, said);
    said.push({ name: sticker.by.name, ...(sticker.note ? { note: sticker.note } : {}) });
  }
  if (places.size === 0) return [];
  const quoted = (note: string) => JSON.stringify(note);
  const named = (people: ReadonlyArray<{ readonly name: string; readonly note?: string }>) => people.map((person) => `${person.name}${person.note ? ` (${quoted(person.note)})` : ""}`).join(", ");
  return [
    "stickers (build on what is upvoted, leave out what is downvoted, answer what is said; what one sits on is what it means):",
    ...[...places.values()].map((place) => {
      const upvoted = place.said.get("upvote");
      const downvoted = place.said.get("downvote");
      const comments = place.said.get("comment");
      return `  ${place.where}: ${[
        ...(upvoted ? [`upvoted by ${named(upvoted)}`] : []),
        ...(downvoted ? [`downvoted by ${named(downvoted)}`] : []),
        ...(comments ?? []).map((comment) => `${comment.name} says ${quoted(comment.note ?? "")}`),
      ].join("; ")}`;
    }),
  ];
}

/** A row by its label ("B2"), or a frame of it ("B2/Home"). */
export const rowOrFrame = (on: string, rows: ReadonlyArray<Row>, frames: ReadonlyArray<Frame>): { row: Row; frame?: Frame } | string => {
  if (on.includes("/")) return findFrame(on, rows, frames);
  const row = rows.find((each) => sameName(each.label, on));
  return row ? { row } : `no row "${on}" — name one by its label ("${rows[0]?.label ?? "A"}"), or a frame as label/frame`;
};

/** The measured element an AI names: by id, part or how it is written first, then by its text; landmarks before the rest. */
export function measuredElement(measure: FrameMeasure, named: string): PartMeasure | undefined {
  const wanted = named.trim().toLowerCase().replace(/^<part\s+([^>]+)>$/, "$1");
  const ranked = [...measure.parts].sort((left, other) => Number(other.landmark === true) - Number(left.landmark === true));
  const written = (part: PartMeasure) => [part.name, part.part ?? ""].map((text) => text.toLowerCase());
  return (
    ranked.find((part) => written(part).includes(wanted)) ??
    ranked.find((part) => written(part).some((text) => text.includes(wanted))) ??
    ranked.find((part) => part.label?.toLowerCase().includes(wanted))
  );
}

/** A sticker an AI puts where its person asked: on an element, at its top
 *  right corner. An upvote or downvote where its person has one already gives
 *  that one its note, rather than a second. */
export function draftSticker(
  input: StickerInput,
  canvas: { readonly rows: ReadonlyArray<Row>; readonly frames: ReadonlyArray<Frame>; readonly parts: ReadonlyArray<CanvasPart>; readonly stickers: ReadonlyArray<Sticker>; readonly rowBoxes: ReadonlyMap<string, Box> },
  measureOf: (frameId: string) => FrameMeasure | undefined,
  by: CanvasAuthor,
  color: string,
  now: Date,
): Sticker | string {
  const drafted = freshSticker(input, canvas, measureOf, by, color, now);
  if (typeof drafted === "string" || drafted.kind === "comment") return drafted;
  const had = canvas.stickers.find(
    (sticker) =>
      sameName(sticker.by.name, by.name) &&
      sticker.kind === drafted.kind &&
      sticker.row === drafted.row &&
      sticker.frame === drafted.frame &&
      sticker.element?.path === drafted.element?.path,
  );
  if (!had) return drafted;
  return drafted.note ? { ...had, note: drafted.note } : had;
}

function freshSticker(
  input: StickerInput,
  canvas: { readonly rows: ReadonlyArray<Row>; readonly frames: ReadonlyArray<Frame>; readonly parts: ReadonlyArray<CanvasPart>; readonly stickers: ReadonlyArray<Sticker>; readonly rowBoxes: ReadonlyMap<string, Box> },
  measureOf: (frameId: string) => FrameMeasure | undefined,
  by: CanvasAuthor,
  color: string,
  now: Date,
): Sticker | string {
  if (input.kind !== "upvote" && input.kind !== "downvote" && input.kind !== "comment") return "'kind' is upvote, downvote or comment";
  const note = typeof input.reason === "string" ? input.reason.trim() : "";
  if (input.kind === "comment" && note === "") return "a comment needs its 'reason'";
  if (note.length > NOTE_MAX) return `'reason' is at most ${NOTE_MAX} characters`;
  const found = rowOrFrame(String(input.target ?? ""), canvas.rows, canvas.frames);
  if (typeof found === "string") return found;
  const { row, frame } = found;
  const element = typeof input.element === "string" && input.element.trim() !== "" ? input.element : undefined;
  if (element && !frame) return "an element is on a frame: name it in 'on' as label/frame";
  const base = { id: crypto.randomUUID(), kind: input.kind, ...(note ? { note } : {}), by, color, row: row.id, at: now.toISOString() } as const;
  if (!frame) {
    const box = canvas.rowBoxes.get(row.id);
    return { ...base, x: (box?.width ?? 0) + 32, y: 16 };
  }
  const version = versionOf(frame, canvas.parts);
  const width = DEVICES[frame.device].width;
  if (!element) return { ...base, frame: frame.id, version, x: width - 20, y: 20 };
  const measure = measureOf(frame.id);
  if (!measuredNow(frame, canvas.parts, measure)) return `${row.label}/${frame.name} is not measured yet: put the sticker on the whole frame, or open the canvas and ask again`;
  const part = measuredElement(measure, element);
  if (!part) return `nothing on ${row.label}/${frame.name} is "${element}" — readFrame lists what is there`;
  const sitsOn: StickerElement = { path: part.path, name: part.name, ...(part.label ? { label: part.label } : {}), ...(part.part ? { part: part.part } : {}) };
  return { ...base, frame: frame.id, version, element: sitsOn, x: Math.min(width - 16, part.x + part.width - 14), y: part.y + 14 };
}

/** What putting a sticker did, for the answer that says so. */
export const stickerDone = (sticker: Sticker): string => `${{ upvote: "upvoted", downvote: "downvoted", comment: "commented" }[sticker.kind]}${sticker.note && sticker.kind !== "comment" ? ` (${JSON.stringify(sticker.note)})` : ""}`;

/** The stickers of a person's an AI takes off: the ones at the place named, of the kind named if it is. */
export function stickersAt(input: StickerInput, stickers: ReadonlyArray<Sticker>, rows: ReadonlyArray<Row>, frames: ReadonlyArray<Frame>, name: string): ReadonlyArray<Sticker> | string {
  const found = rowOrFrame(String(input.target ?? ""), rows, frames);
  if (typeof found === "string") return found;
  const element = typeof input.element === "string" ? input.element.trim().toLowerCase() : "";
  const mine = stickers.filter(
    (sticker) =>
      sameName(sticker.by.name, name) &&
      sticker.row === found.row.id &&
      sticker.frame === found.frame?.id &&
      (input.kind === undefined || sticker.kind === input.kind) &&
      (element === "" ? found.frame === undefined || sticker.element === undefined : [sticker.element?.name, sticker.element?.part, sticker.element?.label].some((text) => text?.toLowerCase().includes(element))),
  );
  return mine.length > 0 ? mine : `no sticker of ${name}'s there`;
}
