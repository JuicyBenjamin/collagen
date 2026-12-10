import { DEVICES, nextLabel, outlineOf, partKey, problemsOf, versionOf, type CanvasAuthor, type DesignPart, type Device, type Proposal, type Screen, type ScreenMeasure } from "./canvasData";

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
  "Draw the whole screen the way a designer would: its bars, navigation and real-looking content (names, titles, counts), not a few controls. It is a picture: no scripts run, nothing loads from the network. Inline SVG for icons; data-ph=\"Building a cabin\" on any box draws a picture placeholder with that label (give it a size or aspect-ratio).",
  "Small changes: 'edits' on set-screen and set-part, each { find, replace, in?: \"html\" | \"css\" }, where 'find' is text that occurs exactly once, rather than sending it all again.",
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
    const where = edit.in ?? "html";
    if (typeof edit.find !== "string" || edit.find === "" || typeof edit.replace !== "string") return `edits[${index}]: needs 'find' and 'replace' text`;
    const count = edited[where].split(edit.find).length - 1;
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

export const missingParts = (html: string, parts: ReadonlyArray<DesignPart>) => partsUsed(html).filter((name) => !parts.some((part) => partKey(part.name) === name));

const pageHeight = (height: number | undefined) => (height ? { height: Math.min(MAX_PAGE, Math.round(height)) } : {});
const ownCss = (css: string | undefined) => (css?.trim() ? { css } : {});

/** A new proposal and its screens, ready to put on the canvas. */
export function draftProposal(input: ProposalInput, existing: ReadonlyArray<Proposal>, by: CanvasAuthor, now: Date): { proposal: Proposal; screens: ReadonlyArray<Screen> } | string {
  if (!Array.isArray(input.screens) || input.screens.length === 0) return "a proposal needs at least one screen";
  if (input.screens.length > MAX_FLOW) return `more than ${MAX_FLOW} screens — split the flow over proposals`;
  for (const [index, screen] of input.screens.entries()) {
    if (typeof screen.html !== "string" || screen.html.trim() === "") return `screens[${index}] "${screen.name}": needs its 'html'`;
    const problem = sourceProblem(screen.html, "html") ?? sourceProblem(screen.css, "css") ?? (typeof screen.html === "string" ? twiceNamed(screen.html) : null);
    if (problem) return `screens[${index}] "${screen.name}": ${problem}`;
  }
  const basedOn: string[] = [];
  for (const label of input.basedOn ?? []) {
    const found = existing.find((each) => sameName(each.label, label));
    if (!found) return `no proposal "${label}" — there are ${existing.map((each) => each.label).join(", ") || "none"}`;
    basedOn.push(found.label);
  }
  const proposal: Proposal = {
    id: crypto.randomUUID(),
    label: nextLabel(existing, basedOn),
    title: String(input.title ?? "").trim() || "Untitled",
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    basedOn,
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
    html: screen.html!,
    ...ownCss(screen.css),
    by,
    at: new Date(now.getTime() + order).toISOString(),
  }));
  return { proposal, screens };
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
  const flow = screens.filter((screen) => screen.proposal === proposal.id);
  const old = flow.find((screen) => sameName(screen.name, String(input.name ?? "")));
  if (!old && flow.length >= MAX_FLOW) return `${proposal.label} has ${MAX_FLOW} screens already`;
  const problem = sourceProblem(input.html, "html") ?? sourceProblem(input.css, "css");
  if (problem) return problem;
  if (!old && (input.edits?.length ?? 0) > 0) return `no screen "${input.name}" on ${proposal.label} to edit — its screens: ${flow.map((each) => each.name).join(", ") || "none"}`;
  const source = { html: input.html ?? old?.html ?? "", css: input.css ?? old?.css ?? "" };
  const edited = editSource(source, input.edits ?? []);
  if (typeof edited === "string") return edited;
  if (edited.html.trim() === "") return "the screen needs its 'html'";
  const named = twiceNamed(edited.html);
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
  const part: DesignPart = { name: old?.name ?? name, ...(edited.html.trim() ? { html: edited.html } : {}), ...ownCss(edited.css), by, at: now.toISOString() };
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
  const head = `${proposal.label} · ${screen.name}: ${screen.device} ${size.width}×${Math.max(size.height, screen.height ?? 0)}${screen.height ? ` (fold at ${size.height})` : ""}, ${screen.theme}`;
  const source = design ? ["html:", screen.html, ...(screen.css ? ["css:", screen.css] : [])] : [];
  if (!measuredNow(screen, parts, measure)) return [head, notMeasured, ...missingLine(screen, parts), ...source].join("\n");
  const problems = [...problemsOf(screen, measure).map((problem) => `  - ${problem}`), ...missingLine(screen, parts)];
  return [head, ...(problems.length === 0 ? ["fits: nothing squeezed, sticking out, clipped or cut off"] : ["wrong:", ...problems]), "as it came out (width×height @x,y in the screen):", ...outlineOf(measure), ...source].join("\n");
}

/** A screen's verdict in one line: fits, or what is wrong. */
export function screenVerdict(proposal: Proposal, screen: Screen, parts: ReadonlyArray<DesignPart>, measure: ScreenMeasure | undefined): string {
  if (!measuredNow(screen, parts, measure)) return [`${proposal.label} · ${screen.name}: not measured yet`, ...missingLine(screen, parts)].join("\n");
  const problems = [...problemsOf(screen, measure).map((problem) => `  - ${problem}`), ...missingLine(screen, parts)];
  return problems.length === 0 ? `${proposal.label} · ${screen.name}: fits` : [`${proposal.label} · ${screen.name}:`, ...problems].join("\n");
}

/** What is on a canvas: its shared parts, then its proposals in the order
 *  they were made, each with its screens in flow order. */
export function canvasLines(proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>): ReadonlyArray<string> {
  const shared = [...parts].sort((left, other) => left.name.localeCompare(other.name));
  return [
    ...(shared.length > 0
      ? [`parts: ${shared.map((part) => `${part.name}${part.html ? "" : " (css)"} (in ${screens.filter((screen) => usesPart(screen.html, part.name, parts)).length} screens)`).join(", ")}`]
      : []),
    ...[...proposals]
      .sort((left, other) => left.at.localeCompare(other.at))
      .flatMap((proposal) => [
        `${proposal.label} "${proposal.title}"${proposal.basedOn.length > 0 ? ` on ${proposal.basedOn.join(", ")}` : ""}, by ${proposal.by.agent ? `${proposal.by.agent} for ${proposal.by.name}` : proposal.by.name}${proposal.note ? ` — ${proposal.note}` : ""}`,
        `  ${
          screens
            .filter((screen) => screen.proposal === proposal.id)
            .sort((left, other) => left.order - other.order)
            .map((screen) => `${screen.name} (${screen.device}${screen.theme === "dark" ? ", dark" : ""})`)
            .join(" → ") || "no screens"
        }`,
      ]),
  ];
}

/** A part as it is written, for get-canvas with 'part'. */
export function partSource(part: DesignPart, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>): string {
  const using = screens.filter((screen) => usesPart(screen.html, part.name, parts));
  return [`part ${part.name}, in ${using.length} screens`, ...(part.html ? ["html:", part.html] : []), ...(part.css ? ["css:", part.css] : [])].join("\n");
}
