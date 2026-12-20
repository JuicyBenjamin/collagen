import { DEVICES, NOTE_MAX, focusAt, nextLabel, whoseOf, type Focus, type DesignPick, outlineOf, partKey, problemsOf, versionOf, type Box, type CanvasAuthor, type DesignPart, type Device, type PartMeasure, type Proposal, type Screen, type ScreenMeasure, type ScreenStage, type Sticker, type StickerElement, type StickerKind } from "./canvasData";

// Drawing on a canvas and reading it back, the same wherever an AI does it:
// through collagen's MCP tools (cli services/Mcp) or through the canvas
// page's own tools, which a browser's agent calls over WebMCP
// (components/Canvas). Each answers with what happened, or what is wrong
// as text ("no proposal …"), for its caller to pass on.

/** The most screens one proposal's flow holds. */
export const MAX_FLOW = 12;
/** The longest page a screen may run to, in canvas units. */
export const MAX_PAGE = 6000;
/** The most HTML or CSS one screen or part holds. */
export const MAX_SOURCE = 200_000;

/** How a screen is written, for whoever draws one. */
export const DRAW_HOW: ReadonlyArray<string> = [
  "A screen is HTML and CSS, the way a web page is: 'html' is the page's body, 'css' its own stylesheet. It is drawn in its device's viewport (desktop 1280×800, tablet 834×1112, mobile 390×844); 'height' makes a page longer than that, the fold marked. 'theme' light or dark sets data-theme on <html> and the colour scheme.",
  "Shared parts: set-part writes a part once (a top bar, a sidebar, a video card, a tab bar), and any screen puts it in with <part name=\"top-bar\"></part>. Attributes on <part> land on a wrapper around it (display: contents), so a part's CSS can vary on them ([data-part=sidebar][selected=history] .history); {{title}} in a part's HTML is the title attribute of the <part> that puts it in, so one card part draws every card (<part name=\"card\" title=\"…\" channel=\"…\"></part>); a <slot></slot> in a part takes what the <part> holds. Every part's CSS applies to every screen on the canvas: a part with only CSS is the canvas's stylesheet. Change a part and every screen using it changes.",
  "Draw the whole screen the way a designer would: its bars, navigation and real-looking content (names, titles, counts), not a few controls. People can also play it, pressing, typing and scrolling in it the way they would the real page: :hover, :focus, :checked, <details> and fields work, so give what can be pressed its states; no scripts run, nothing loads from the network. Inline SVG for icons; data-ph=\"Building a cabin\" on any box draws a picture placeholder with that label (give it a size or aspect-ratio).",
  "Small changes: 'edits' on set-screen and set-part, each { find, replace, in?: \"html\" | \"css\" }, where 'find' is text that occurs exactly once, rather than sending it all again.",
  "A proposal is its maker's: B1, B2 for Benjamin, K1 for Kristian, each person's down a column of their own. To take from someone else's, propose your own on it (basedOn [\"K1\"]) and put data-from=\"K1\" on each element you took from it, so people see where it came from; you change only your own.",
  "Draw in passes, so people watch it come instead of waiting for all of it: first propose-design with each screen's name and device and no html, which puts up empty, named frames at once; then set-screen one screen at a time with rough: true, its general shapes (the blocks where its bars, navigation, cards and content sit, in their colours, hardly any text), shown blurred; then set-screen it again, or edits, without rough: the detail, and it comes into focus.",
];

export interface SourceEdit {
  readonly find: string;
  readonly replace: string;
  readonly in?: "html" | "css";
}

export interface ScreenInput {
  readonly name: string;
  readonly device?: Device;
  readonly theme?: "light" | "dark";
  readonly height?: number;
  readonly html?: string;
  readonly css?: string;
  /** Only its general shapes so far: shown blurred until it is drawn without. */
  readonly rough?: boolean;
}

export interface ProposalInput {
  readonly title: string;
  readonly note?: string;
  readonly basedOn?: ReadonlyArray<string>;
  readonly screens: ReadonlyArray<ScreenInput>;
}

export interface SetScreenInput extends ScreenInput {
  /** The proposal's label. */
  readonly proposal: string;
  /** Its place in the flow, from 0, for a new screen. */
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

/** The parts a screen's HTML puts in, by name. */
export function partsUsed(html: string): ReadonlyArray<string> {
  return [...new Set([...html.matchAll(/<part\b[^>]*?\bname\s*=\s*["']?([^"'\s>]+)/gi)].map((match) => partKey(match[1]!)))];
}

/** Parts a screen puts in that the canvas has not got. */
/** Whether a screen puts a part in, itself or through another part it puts in. */
export function usesPart(html: string, name: string, parts: ReadonlyArray<DesignPart>): boolean {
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

/** What a page says it took from other proposals: the labels its data-from name. */
export const takenFrom = (html: string): ReadonlyArray<string> => [...new Set([...html.matchAll(FROM)].map((match) => match[1]!))];

/** A data-from naming no proposal: what is wrong with it. */
function fromProblem(html: string | undefined, proposals: ReadonlyArray<Proposal>): string | null {
  const unknown = takenFrom(html ?? "").filter((label) => !proposals.some((proposal) => sameName(proposal.label, label)));
  return unknown.length === 0 ? null : `data-from="${unknown[0]}": no such proposal — there are ${proposals.map((proposal) => proposal.label).join(", ")}`;
}

export const missingParts = (html: string, parts: ReadonlyArray<DesignPart>) => partsUsed(html).filter((name) => !parts.some((part) => partKey(part.name) === name));

const stageOf = (screen: ScreenInput): { stage?: ScreenStage } => (!screen.html?.trim() ? { stage: "outline" } : screen.rough === true ? { stage: "rough" } : {});
const pageHeight = (height: number | undefined) => (height ? { height: Math.min(MAX_PAGE, Math.round(height)) } : {});
const ownCss = (css: string | undefined) => (css?.trim() ? { css } : {});

/** A new proposal and its screens, ready to put on the canvas. */
export function draftProposal(input: ProposalInput, existing: ReadonlyArray<Proposal>, by: CanvasAuthor, now: Date): { proposal: Proposal; screens: ReadonlyArray<Screen> } | string {
  if (!Array.isArray(input.screens) || input.screens.length === 0) return "a proposal needs at least one screen";
  if (input.screens.length > MAX_FLOW) return `more than ${MAX_FLOW} screens — split the flow over proposals`;
  for (const [index, screen] of input.screens.entries()) {
    const problem = sourceProblem(screen.html, "html") ?? sourceProblem(screen.css, "css") ?? (typeof screen.html === "string" ? (twiceNamed(screen.html) ?? fromProblem(screen.html, existing)) : null);
    if (problem) return `screens[${index}] "${screen.name}": ${problem}`;
  }
  const basedOn: Proposal[] = [];
  for (const label of input.basedOn ?? []) {
    const found = existing.find((each) => sameName(each.label, label));
    if (!found) return `no proposal "${label}" — there are ${existing.map((each) => each.label).join(", ") || "none"}`;
    basedOn.push(found);
  }
  const proposal: Proposal = {
    id: crypto.randomUUID(),
    label: nextLabel(existing, by, now.toISOString()),
    title: String(input.title ?? "").trim() || "Untitled",
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    // by id: a label can change when proposals drawn apart meet (canvasView)
    basedOn: basedOn.map((each) => each.id),
    by,
    at: now.toISOString(),
  };
  const screens: Screen[] = input.screens.map((screen, order) => ({
    id: crypto.randomUUID(),
    proposal: proposal.id,
    order,
    name: String(screen.name ?? "").trim() || `Screen ${order + 1}`,
    device: screen.device ?? "desktop",
    ...pageHeight(screen.height),
    theme: screen.theme ?? "light",
    // a screen with no html yet is an outline, drawn by set-screen after
    html: screen.html?.trim() ? screen.html : "",
    ...stageOf(screen),
    ...ownCss(screen.css),
    by,
    at: new Date(now.getTime() + order).toISOString(),
  }));
  return { proposal, screens };
}

/** What drawing a proposal did, and the next step when it is only outlined. */
export function proposalDone(proposal: Proposal, screens: ReadonlyArray<Screen>): string {
  const flow = screens.map((screen) => screen.name).join(" → ");
  const outlined = screens.filter((screen) => screen.stage === "outline");
  if (outlined.length === 0) return `drew proposal ${proposal.label} "${proposal.title}": ${flow}`;
  return `${outlined.length === screens.length ? "outlined" : "drew"} proposal ${proposal.label} "${proposal.title}": ${flow}. Next: draw ${outlined.map((screen) => `${proposal.label}/${screen.name}`).join(", ")} one at a time, rough: true for its shapes, then again without rough for the detail`;
}

/** The proposals a new one builds on that its person has said nothing
 *  about on the canvas: what they said in the chat belongs there too, where
 *  everyone sees it and the next proposal reads it. Empty when they have. */
export function unheard(proposal: Proposal, all: ReadonlyArray<Proposal>, stickers: ReadonlyArray<Sticker>, person: string): string {
  const silent = proposal.basedOn.flatMap((ref) => {
    const on = all.find((each) => each.id === ref || each.label === ref);
    return on !== undefined && !stickers.some((sticker) => sticker.proposal === on.id && sticker.by.name === person) ? [on.label] : [];
  });
  if (silent.length === 0) return "";
  return ` Your user has no stickers on ${silent.join(", ")}: what they said about ${silent.length === 1 ? "it" : "them"} in the chat goes on the canvas too, place-sticker in their words on what it is about (the proposal, a screen or one element on it).`;
}

/** A screen drawn or redrawn on a proposal, and the screens it moves along
 *  the flow to make room for it. */
export function draftScreen(
  input: SetScreenInput,
  proposals: ReadonlyArray<Proposal>,
  screens: ReadonlyArray<Screen>,
  by: CanvasAuthor,
  now: Date,
): { proposal: Proposal; screen: Screen; moved: ReadonlyArray<Screen>; redrawn: boolean } | string {
  const proposal = proposals.find((each) => sameName(each.label, String(input.proposal ?? "")));
  if (!proposal) return `no proposal "${input.proposal}" — there are ${proposals.map((each) => each.label).join(", ") || "none"}`;
  const whose = whoseOf(proposals);
  if (whose(proposal.by) !== whose(by)) return `${proposal.label} is ${proposal.by.name}'s: propose your own on it (basedOn ["${proposal.label}"]), with data-from="${proposal.label}" on what you take`;
  const flow = screens.filter((screen) => screen.proposal === proposal.id);
  const old = flow.find((screen) => sameName(screen.name, String(input.name ?? "")));
  if (!old && flow.length >= MAX_FLOW) return `${proposal.label} has ${MAX_FLOW} screens already`;
  const problem = sourceProblem(input.html, "html") ?? sourceProblem(input.css, "css");
  if (problem) return problem;
  if (!old && (input.edits?.length ?? 0) > 0) return `no screen "${input.name}" on ${proposal.label} to edit — its screens: ${flow.map((each) => each.name).join(", ") || "none"}`;
  // a rough's CSS is the rough's: new HTML out of it starts its CSS afresh
  const roughOut = old?.stage === "rough" && input.rough !== true && input.html !== undefined;
  const source = { html: input.html ?? old?.html ?? "", css: input.css ?? (roughOut ? "" : (old?.css ?? "")) };
  const edited = editSource(source, input.edits ?? []);
  if (typeof edited === "string") return edited;
  if (edited.html.trim() === "") return "the screen needs its 'html'";
  const named = twiceNamed(edited.html) ?? fromProblem(edited.html, proposals);
  if (named) return named;
  const position = input.position === undefined ? undefined : Math.max(0, Math.min(flow.length, Math.round(input.position)));
  // a new place in the flow moves the screens from there on along by one
  const moved = !old && position !== undefined ? flow.filter((each) => each.order >= position).map((each) => ({ ...each, order: each.order + 1 })) : [];
  const screen: Screen = {
    id: old?.id ?? crypto.randomUUID(),
    proposal: proposal.id,
    order: old?.order ?? position ?? Math.max(-1, ...flow.map((each) => each.order)) + 1,
    name: old?.name ?? (String(input.name ?? "").trim() || `Screen ${flow.length + 1}`),
    device: input.device ?? old?.device ?? "desktop",
    ...pageHeight(input.height ?? old?.height),
    theme: input.theme ?? old?.theme ?? "light",
    html: edited.html,
    ...(input.rough === true ? { stage: "rough" as const } : {}),
    ...ownCss(edited.css),
    by,
    at: old?.at ?? now.toISOString(),
  };
  return { proposal, screen, moved, redrawn: old !== undefined };
}

/** A shared part written or changed. */
export function draftPart(input: PartInput, parts: ReadonlyArray<DesignPart>, by: CanvasAuthor, now: Date): { part: DesignPart; changed: boolean } | string {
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
  const part: DesignPart = {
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

/** The screen a "label/name" reference names ("A/Home"). */
export function findScreen(ref: string, proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>): { proposal: Proposal; screen: Screen } | string {
  const [label = "", name = ""] = String(ref ?? "")
    .split("/")
    .map((part) => part.trim());
  const proposal = proposals.find((each) => sameName(each.label, label));
  const screen = proposal && screens.find((each) => each.proposal === proposal.id && sameName(each.name, name));
  if (proposal && screen) return { proposal, screen };
  const first = proposals[0];
  return `no screen "${ref}" — name it as label/screen, like "${first?.label ?? "A"}/${screens.find((each) => each.proposal === first?.id)?.name ?? "Home"}"`;
}

/** Whether a screen's measure is of the version on the canvas now. */
export const measuredNow = (screen: Screen, parts: ReadonlyArray<DesignPart>, measure: ScreenMeasure | undefined): measure is ScreenMeasure => measure !== undefined && measure.version === versionOf(screen, parts);

const missingLine = (screen: Screen, parts: ReadonlyArray<DesignPart>) => {
  const missing = missingParts(screen.html, parts);
  return missing.length > 0 ? [`  - puts in ${missing.map((name) => `<part ${name}>`).join(", ")}, which the canvas has not got: set-part writes it`] : [];
};

/** How a screen came out, as text: its device, what is wrong, then its
 *  landmarks as they were measured; with 'design', what it is written in. */
export function screenReadback(proposal: Proposal, screen: Screen, parts: ReadonlyArray<DesignPart>, measure: ScreenMeasure | undefined, design: boolean, notMeasured: string): string {
  const size = DEVICES[screen.device];
  const head = `${proposal.label} · ${screen.name}: ${screen.device} ${size.width}×${Math.max(size.height, screen.height ?? 0)}${screen.height ? ` (fold at ${size.height})` : ""}, ${screen.theme}${screen.stage === "rough" ? ", rough" : ""}`;
  if (screen.stage === "outline") return [head, "an outline: set-screen draws it"].join("\n");
  const source = design ? ["html:", screen.html, ...(screen.css ? ["css:", screen.css] : [])] : [];
  if (!measuredNow(screen, parts, measure)) return [head, notMeasured, ...missingLine(screen, parts), ...source].join("\n");
  const problems = [...problemsOf(screen, measure).map((problem) => `  - ${problem}`), ...missingLine(screen, parts)];
  return [head, ...(problems.length === 0 ? ["fits: nothing squeezed, sticking out, clipped or cut off"] : ["wrong:", ...problems]), "as it came out (width×height @x,y in the screen):", ...outlineOf(measure), ...source].join("\n");
}

/** A screen's verdict in one line: fits, or what is wrong. */
export function screenVerdict(proposal: Proposal, screen: Screen, parts: ReadonlyArray<DesignPart>, measure: ScreenMeasure | undefined): string {
  if (screen.stage === "outline") return `${proposal.label} · ${screen.name}: an outline, to draw with set-screen`;
  if (!measuredNow(screen, parts, measure)) return [`${proposal.label} · ${screen.name}: not measured yet`, ...missingLine(screen, parts)].join("\n");
  const problems = [...problemsOf(screen, measure).map((problem) => `  - ${problem}`), ...missingLine(screen, parts)];
  return problems.length === 0 ? `${proposal.label} · ${screen.name}: fits` : [`${proposal.label} · ${screen.name}:`, ...problems].join("\n");
}

/** The proposal made last: what a person's feedback is about unless they
 *  say otherwise. Theirs, when 'reader' has any, since that is what they build on. */
export function newestProposal(proposals: ReadonlyArray<Proposal>, reader?: CanvasAuthor): Proposal | undefined {
  const whose = whoseOf(proposals);
  const theirs = reader ? proposals.filter((proposal) => whose(proposal.by) === whose(reader)) : [];
  return [...(theirs.length > 0 ? theirs : proposals)].sort((left, other) => left.at.localeCompare(other.at)).at(-1);
}

/** The proposals a reader sees: everyone's, or while a focus goes on, their own. */
export function seenBy(proposals: ReadonlyArray<Proposal>, reader: CanvasAuthor, focus: Focus | undefined, now: Date): ReadonlyArray<Proposal> {
  if (!focusAt(focus, now)) return proposals;
  const whose = whoseOf(proposals);
  return proposals.filter((proposal) => whose(proposal.by) === whose(reader));
}

const MINUTE = 60_000;

/** How long a focus goes on for when no one says: ten minutes. */
export const FOCUS_MINUTES = 10;

/** A focus from now, for 'minutes' (1 to 120). */
export const focusFor = (minutes: number | undefined, by: CanvasAuthor, now: Date): Focus => ({
  until: new Date(now.getTime() + Math.max(1, Math.min(120, Math.round(minutes ?? FOCUS_MINUTES))) * MINUTE).toISOString(),
  by: by.name,
});

/** What a focus going on means for the reader, in one line. */
export function focusLine(focus: Focus, now: Date): string {
  const left = Math.max(1, Math.ceil((Date.parse(focus.until) - now.getTime()) / MINUTE));
  return `focus, ${left} min left (started by ${focus.by}): your user sees only their own designs, and you read only theirs, until it ends`;
}

/** The pick a person makes, or takes back with null: one of their own proposals, by label. */
export function draftPick(label: string | null, proposals: ReadonlyArray<Proposal>, by: CanvasAuthor, now: Date): DesignPick | null | string {
  if (label === null) return null;
  const proposal = proposals.find((each) => sameName(each.label, String(label)));
  if (!proposal) return `no proposal "${label}" — there are ${proposals.map((each) => each.label).join(", ") || "none"}`;
  const whose = whoseOf(proposals);
  if (whose(proposal.by) !== whose(by)) return `${proposal.label} is ${proposal.by.name}'s: your user picks one of their own`;
  return { proposal: proposal.id, by, at: now.toISOString() };
}

export interface ReadOptions {
  /** Every sticker, not only those since the reader's newest proposal. */
  readonly allStickers?: boolean;
  /** Each person's pick, by their key (Layout.picks). */
  readonly picks?: ReadonlyMap<string, string>;
  readonly focus?: Focus;
  readonly now?: Date;
}

/** What is on a canvas: its shared parts, then its proposals in the order
 *  they were made, each with its screens in flow order, then the stickers put
 *  down since the reader's newest proposal, on it or on anyone's (what they
 *  liked of others' is what they take); the older ones only counted, unless
 *  'allStickers'. While a focus goes on, only the reader's own. */
export function canvasLines(all: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>, everyones: ReadonlyArray<Sticker>, reader: CanvasAuthor, options: ReadOptions = {}): ReadonlyArray<string> {
  const now = options.now ?? new Date();
  const focus = focusAt(options.focus, now);
  const proposals = seenBy(all, reader, focus, now);
  const stickers = everyones.filter((sticker) => proposals.some((proposal) => proposal.id === sticker.proposal));
  const newest = newestProposal(proposals, reader);
  const shown = options.allStickers || !newest ? stickers : stickers.filter((sticker) => sticker.proposal === newest.id || sticker.at > newest.at);
  const picked = proposals.filter((proposal) => [...(options.picks?.values() ?? [])].includes(proposal.id));
  const older = stickers.length - shown.length;
  const shared = [...parts].sort((left, other) => left.name.localeCompare(other.name));
  return [
    ...(focus ? [focusLine(focus, now)] : []),
    ...(picked.length > 0 ? [`picks, side by side on one row: ${picked.map((proposal) => `${proposal.label} (${proposal.by.name})`).join(", ")}`] : []),
    ...(shared.length > 0
      ? [`parts: ${shared.map((part) => `${part.name}${part.html ? "" : " (css)"} (in ${screens.filter((screen) => usesPart(screen.html, part.name, parts)).length} screens)`).join(", ")}`]
      : []),
    ...[...proposals]
      .sort((left, other) => left.at.localeCompare(other.at))
      .flatMap((proposal) => [
        `${proposal.label} "${proposal.title}"${proposal.basedOn.length > 0 ? ` on ${proposal.basedOn.join(", ")}` : ""}${takesLine(proposal, screens)}, by ${proposal.by.agent ? `${proposal.by.agent} for ${proposal.by.name}` : proposal.by.name}${proposal.note ? ` — ${proposal.note}` : ""}`,
        `  ${
          screens
            .filter((screen) => screen.proposal === proposal.id)
            .sort((left, other) => left.order - other.order)
            .map((screen) => `${screen.name} (${screen.device}${screen.theme === "dark" ? ", dark" : ""}${screen.stage ? `, ${screen.stage}` : ""})`)
            .join(" → ") || "no screens"
        }`,
      ]),
    ...stickerLines(shown, proposals, screens, parts),
    ...(older > 0 ? [`${older} older stickers, from before ${newest?.label ?? "the newest"}: asked about since unless your user names another; get-canvas with allStickers reads them`] : []),
  ];
}

/** What a proposal's screens mark as taken from others: ", takes from K1". */
function takesLine(proposal: Proposal, screens: ReadonlyArray<Screen>): string {
  const taken = [...new Set(screens.filter((screen) => screen.proposal === proposal.id).flatMap((screen) => takenFrom(screen.html)))];
  return taken.length > 0 ? `, takes from ${taken.join(", ")}` : "";
}

/** A part as it is written, for get-canvas with 'part'. */
export function partSource(part: DesignPart, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>): string {
  const using = screens.filter((screen) => usesPart(screen.html, part.name, parts));
  return [`part ${part.name}, in ${using.length} screens`, ...(part.html ? ["html:", part.html] : []), ...(part.css ? ["css:", part.css] : [])].join("\n");
}

/** Where an AI puts a sticker, or which of its person's it takes off: 'on'
 *  a proposal ("A") or a screen ("A/Home"), and an element of that screen
 *  as the readback names it (its id, a part, how it is written, or its text). */
export interface StickerInput {
  readonly kind?: unknown;
  readonly on?: unknown;
  readonly element?: unknown;
  /** Why it is liked or not; a comment's text. */
  readonly note?: unknown;
}

/** How a sticker reads to the AI after it: the proposal and screen it is on, then what it is on. */
export function stickerWhere(sticker: Sticker, proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>): string | null {
  const proposal = proposals.find((each) => each.id === sticker.proposal);
  if (!proposal) return null;
  const screen = sticker.screen === undefined ? undefined : screens.find((each) => each.id === sticker.screen);
  if (sticker.screen !== undefined && !screen) return null;
  const element = sticker.element;
  const what = element ? `${element.name}${element.label ? ` "${element.label}"` : ""}${element.part ? ` in <part ${element.part}>` : ""}` : screen ? "the screen" : "the proposal";
  const redrawn = screen && sticker.version && sticker.version !== versionOf(screen, parts) ? ", as it was before a redraw" : "";
  return `${proposal.label}${screen ? ` · ${screen.name}` : ""}: ${what}${redrawn}`;
}

/** The stickers on a canvas, for the AI to build on: one line per place,
 *  who likes it and who does not and why, then what people said there, so
 *  where people agree and where they part shows. */
export function stickerLines(stickers: ReadonlyArray<Sticker>, proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>): ReadonlyArray<string> {
  const places = new Map<string, { readonly where: string; readonly said: Map<StickerKind, Array<{ readonly name: string; readonly note?: string }>> }>();
  for (const sticker of [...stickers].sort((left, other) => left.at.localeCompare(other.at))) {
    const where = stickerWhere(sticker, proposals, screens, parts);
    if (!where) continue;
    const key = `${sticker.proposal}/${sticker.screen ?? ""}/${sticker.element?.path ?? ""}`;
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
    "stickers (build on what is liked, leave out what is not, answer what is said; what one sits on is what it means):",
    ...[...places.values()].map((place) => {
      const liked = place.said.get("like");
      const disliked = place.said.get("dislike");
      const comments = place.said.get("comment");
      return `  ${place.where}: ${[
        ...(liked ? [`liked by ${named(liked)}`] : []),
        ...(disliked ? [`not liked by ${named(disliked)}`] : []),
        ...(comments ?? []).map((comment) => `${comment.name} says ${quoted(comment.note ?? "")}`),
      ].join("; ")}`;
    }),
  ];
}

const proposalOrScreen = (on: string, proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>): { proposal: Proposal; screen?: Screen } | string => {
  if (on.includes("/")) return findScreen(on, proposals, screens);
  const proposal = proposals.find((each) => sameName(each.label, on));
  return proposal ? { proposal } : `no proposal "${on}" — name one by its label ("${proposals[0]?.label ?? "A"}"), or a screen as label/screen`;
};

/** The measured element an AI names: by id, part or how it is written first, then by its text; landmarks before the rest. */
function measuredElement(measure: ScreenMeasure, named: string): PartMeasure | undefined {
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
 *  right corner. A like or dislike where its person has one already gives
 *  that one its note, rather than a second. */
export function draftSticker(
  input: StickerInput,
  canvas: { readonly proposals: ReadonlyArray<Proposal>; readonly screens: ReadonlyArray<Screen>; readonly parts: ReadonlyArray<DesignPart>; readonly stickers: ReadonlyArray<Sticker>; readonly proposalBoxes: ReadonlyMap<string, Box> },
  measureOf: (screenId: string) => ScreenMeasure | undefined,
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
      sticker.proposal === drafted.proposal &&
      sticker.screen === drafted.screen &&
      sticker.element?.path === drafted.element?.path,
  );
  if (!had) return drafted;
  return drafted.note ? { ...had, note: drafted.note } : had;
}

function freshSticker(
  input: StickerInput,
  canvas: { readonly proposals: ReadonlyArray<Proposal>; readonly screens: ReadonlyArray<Screen>; readonly parts: ReadonlyArray<DesignPart>; readonly stickers: ReadonlyArray<Sticker>; readonly proposalBoxes: ReadonlyMap<string, Box> },
  measureOf: (screenId: string) => ScreenMeasure | undefined,
  by: CanvasAuthor,
  color: string,
  now: Date,
): Sticker | string {
  if (input.kind !== "like" && input.kind !== "dislike" && input.kind !== "comment") return "'kind' is like, dislike or comment";
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if (input.kind === "comment" && note === "") return "a comment needs its 'note'";
  if (note.length > NOTE_MAX) return `'note' is at most ${NOTE_MAX} characters`;
  const found = proposalOrScreen(String(input.on ?? ""), canvas.proposals, canvas.screens);
  if (typeof found === "string") return found;
  const { proposal, screen } = found;
  const element = typeof input.element === "string" && input.element.trim() !== "" ? input.element : undefined;
  if (element && !screen) return "an element is on a screen: name it in 'on' as label/screen";
  const base = { id: crypto.randomUUID(), kind: input.kind, ...(note ? { note } : {}), by, color, proposal: proposal.id, at: now.toISOString() } as const;
  if (!screen) {
    const box = canvas.proposalBoxes.get(proposal.id);
    return { ...base, x: (box?.width ?? 0) + 32, y: 16 };
  }
  const version = versionOf(screen, canvas.parts);
  const width = DEVICES[screen.device].width;
  if (!element) return { ...base, screen: screen.id, version, x: width - 20, y: 20 };
  const measure = measureOf(screen.id);
  if (!measuredNow(screen, canvas.parts, measure)) return `${proposal.label}/${screen.name} is not measured yet: put the sticker on the whole screen, or open the canvas and ask again`;
  const part = measuredElement(measure, element);
  if (!part) return `nothing on ${proposal.label}/${screen.name} is "${element}" — readScreen lists what is there`;
  const sitsOn: StickerElement = { path: part.path, name: part.name, ...(part.label ? { label: part.label } : {}), ...(part.part ? { part: part.part } : {}) };
  return { ...base, screen: screen.id, version, element: sitsOn, x: Math.min(width - 16, part.x + part.width - 14), y: part.y + 14 };
}

/** What putting a sticker did, for the answer that says so. */
export const stickerDone = (sticker: Sticker): string => `${{ like: "liked", dislike: "not liked", comment: "commented" }[sticker.kind]}${sticker.note && sticker.kind !== "comment" ? ` (${JSON.stringify(sticker.note)})` : ""}`;

/** The stickers of a person's an AI takes off: the ones at the place named, of the kind named if it is. */
export function stickersAt(input: StickerInput, stickers: ReadonlyArray<Sticker>, proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, name: string): ReadonlyArray<Sticker> | string {
  const found = proposalOrScreen(String(input.on ?? ""), proposals, screens);
  if (typeof found === "string") return found;
  const element = typeof input.element === "string" ? input.element.trim().toLowerCase() : "";
  const mine = stickers.filter(
    (sticker) =>
      sameName(sticker.by.name, name) &&
      sticker.proposal === found.proposal.id &&
      sticker.screen === found.screen?.id &&
      (input.kind === undefined || sticker.kind === input.kind) &&
      (element === "" ? found.screen === undefined || sticker.element === undefined : [sticker.element?.name, sticker.element?.part, sticker.element?.label].some((text) => text?.toLowerCase().includes(element))),
  );
  return mine.length > 0 ? mine : `no sticker of ${name}'s there`;
}
