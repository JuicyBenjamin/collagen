// A canvas: design proposals laid out as flows, kept by collagen as a Yjs
// document (cli services/Canvases) and drawn by the canvas page
// (components/Canvas). This is what both sides agree on.
//
// A proposal is one take on a design: A, B, C when it starts fresh, or
// named from the proposals it takes from when it builds on them (A1, A2 on
// A; AC1 on A and C). That is all the history a canvas keeps: people look,
// pick what they like from any of them, and the next take builds on that,
// whenever it was made. Its screens are a flow: each a viewport of a
// device, left to right in the order a person meets them, no arrows: the
// screens say how they follow on. A screen is HTML and CSS, the way a web
// page is; parts a canvas shares (a top bar, a card) are written once and
// used by name in any screen. Where everything goes is worked out from
// the canvas alone (layoutOf), the same on every page and in collagen, so a
// canvas is never arranged by hand.

/** The Yjs maps on a canvas's document. */
export const PROPOSALS = "proposals";
export const SCREENS = "screens";
/** How each screen came out, as a page measured it: what an AI reads back. */
export const MEASURES = "measures";
/** Parts the canvas's screens share, by name. */
export const PARTS = "parts";
export const STICKERS = "stickers";

/** Who put something on a canvas: a person, or a person's AI. */
export interface CanvasAuthor {
  readonly name: string;
  /** The AI that did it for them, as collagen names it ("Claude Code"). */
  readonly agent?: string;
}

/** One take on the design. */
export interface Proposal {
  readonly id: string;
  /** "A", "B" when it starts fresh; "A1", "AC1" when it builds on others. */
  readonly label: string;
  readonly title: string;
  /** What it tries, or what it takes from the proposals it builds on. */
  readonly note?: string;
  /** Labels of the proposals it builds on. */
  readonly basedOn: ReadonlyArray<string>;
  readonly by: CanvasAuthor;
  /** UTC, ISO 8601. */
  readonly at: string;
}

/** The canvas's own facts, in its document so they travel with it:
 *  "ticket", the id of the ticket it designs. */
export const ABOUT = "about";

export type Device = "desktop" | "tablet" | "mobile";

export type ScreenStage = "outline" | "rough";

/** The viewport of each device, in canvas units. */
export const DEVICES: Readonly<Record<Device, { readonly width: number; readonly height: number }>> = {
  desktop: { width: 1280, height: 800 },
  tablet: { width: 834, height: 1112 },
  mobile: { width: 390, height: 844 },
};

/** One screen of a proposal's flow. */
export interface Screen {
  readonly id: string;
  readonly proposal: string;
  /** Its place in the flow, from 0. */
  readonly order: number;
  /** What the screen is ("Home", "Watch"). */
  readonly name: string;
  readonly device: Device;
  /** How long the page runs, for one taller than its device: the fold is
   *  marked where the device's viewport ends. */
  readonly height?: number;
  readonly theme: "light" | "dark";
  /** The page's body: HTML, where <part name="…"> puts a shared part.
   *  Empty while the screen is only an outline. */
  readonly html: string;
  /** How far drawing it has come: an outline is an empty frame with its
   *  name, a rough screen has its general shapes and shows blurred; none
   *  when it is drawn in detail. */
  readonly stage?: ScreenStage;
  /** The screen's own CSS, on top of the parts'. */
  readonly css?: string;
  readonly by: CanvasAuthor;
  readonly at: string;
}

/** A part the canvas's screens share: written once, used in any screen as
 *  <part name="…">. Its CSS applies to every screen on the canvas, so a part
 *  with CSS and no HTML is the canvas's stylesheet. */
export interface DesignPart {
  readonly name: string;
  /** What <part name="…"> stands for; a <slot> in it takes what the <part> holds. */
  readonly html?: string;
  readonly css?: string;
  readonly by: CanvasAuthor;
  readonly at: string;
}

/** How a part is kept: its name, whatever the case. */
export const partKey = (name: string) => name.trim().toLowerCase();

// --- where everything goes ---------------------------------------------------

/** Room between screens of a flow. */
export const SCREEN_GAP = 200;
/** Above a proposal's screens: its label, title and note. */
export const PROPOSAL_HEAD = 150;
/** Between one proposal's flow and the next. */
export const PROPOSAL_GAP = 220;
/** Above a screen: its name. */
export const SCREEN_HEAD = 56;

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Layout {
  readonly proposals: ReadonlyMap<string, Box>;
  /** The screen's viewport; its name sits SCREEN_HEAD above it. */
  readonly screens: ReadonlyMap<string, Box>;
  readonly bounds: Box;
}

/** How wide a row of proposals runs before the next one starts a row of
 *  its own: about four desktop screens, or the widest flow if that is wider. */
export const ROW_WIDTH = 4 * DEVICES.desktop.width + 3 * SCREEN_GAP;

/** Where every proposal and screen of a canvas goes: proposals in the order
 *  they were made, side by side while a row has room, each one's screens
 *  left to right. */
export function layoutOf(proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>): Layout {
  const flows = new Map<string, Screen[]>();
  for (const screen of screens) flows.set(screen.proposal, [...(flows.get(screen.proposal) ?? []), screen]);
  const sized = [...proposals]
    .sort((left, other) => left.at.localeCompare(other.at) || left.id.localeCompare(other.id))
    .map((proposal) => {
      const flow = (flows.get(proposal.id) ?? []).sort((left, other) => left.order - other.order || left.at.localeCompare(other.at));
      const widths = flow.map((screen) => DEVICES[screen.device].width);
      const tallest = Math.max(0, ...flow.map((screen) => Math.max(DEVICES[screen.device].height, screen.height ?? 0)));
      return {
        proposal,
        flow,
        width: Math.max(widths.reduce((sum, width) => sum + width, 0) + SCREEN_GAP * Math.max(0, widths.length - 1), DEVICES.desktop.width),
        height: PROPOSAL_HEAD + SCREEN_HEAD + (tallest || DEVICES.desktop.height / 2),
      };
    });
  const rowWidth = Math.max(ROW_WIDTH, ...sized.map((each) => each.width));
  const proposalBoxes = new Map<string, Box>();
  const screenBoxes = new Map<string, Box>();
  let top = 0;
  let left = 0;
  let rowHeight = 0;
  let right = 0;
  for (const { proposal, flow, width, height } of sized) {
    if (left > 0 && left + width > rowWidth) {
      top += rowHeight + PROPOSAL_GAP;
      left = 0;
      rowHeight = 0;
    }
    proposalBoxes.set(proposal.id, { x: left, y: top, width, height });
    let screenLeft = left;
    for (const screen of flow) {
      const size = DEVICES[screen.device];
      screenBoxes.set(screen.id, { x: screenLeft, y: top + PROPOSAL_HEAD + SCREEN_HEAD, width: size.width, height: Math.max(size.height, screen.height ?? 0) });
      screenLeft += size.width + SCREEN_GAP;
    }
    right = Math.max(right, left + width);
    rowHeight = Math.max(rowHeight, height);
    left += width + PROPOSAL_GAP;
  }
  return { proposals: proposalBoxes, screens: screenBoxes, bounds: { x: 0, y: 0, width: right, height: sized.length ? top + rowHeight : 0 } };
}

/** The label a new proposal gets: the next free letter when it starts
 *  fresh, or what it builds on with the next number ("A1", "AC2"). */
export function nextLabel(proposals: ReadonlyArray<Proposal>, basedOn: ReadonlyArray<string>): string {
  const taken = new Set(proposals.map((proposal) => proposal.label));
  if (basedOn.length === 0) {
    for (let index = 0; ; index++) {
      const label = index < 26 ? String.fromCharCode(65 + index) : `${String.fromCharCode(65 + (index % 26))}${Math.floor(index / 26)}`;
      if (!taken.has(label)) return label;
    }
  }
  // each letter once: on AB1, B and C is ABC, not ABBC
  const stem = [...new Set(basedOn.flatMap((label) => [...label.replace(/\d+$/, "")]))].join("");
  for (let number = 1; ; number++) if (!taken.has(`${stem}${number}`)) return `${stem}${number}`;
}

// --- how a screen came out ---------------------------------------------------

/** One element of a drawn screen, measured: its box in the screen, in
 *  canvas units, and what is wrong with how it came out. */
export interface PartMeasure {
  /** Where it is in the page: element indexes from the body, "0.2.1". */
  readonly path: string;
  /** How it is written: its tag, id and first classes ("nav#sidebar", "div.card"). */
  readonly name: string;
  /** The shared part it is drawn from, for the outermost element of one. */
  readonly part?: string;
  /** Its own text, or what it shows, cut short. */
  readonly label?: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Text that wants this much more room than it got, and is not cut short on purpose (an ellipsis, a line clamp). */
  readonly squeezed?: number;
  /** How far it reaches past the element holding it, which does not scroll or clip. */
  readonly outside?: number;
  /** How much of it an element that clips (overflow hidden) cuts off. */
  readonly clipped?: number;
  /** Below the end of the screen, and not inside anything that scrolls. */
  readonly cut?: boolean;
  /** One of the page's landmarks, shown in its outline: an id, a part, a header, nav, main, aside, footer, section, heading. */
  readonly landmark?: boolean;
  /** How deep it sits among the landmarks, for the outline. */
  readonly depth?: number;
}

export interface ScreenMeasure {
  /** The screen as it was when measured (versionOf): another is stale. */
  readonly version: string;
  /** How tall the page came out, whatever the screen shows of it. */
  readonly contentHeight: number;
  /** Where the content ends, when the page is shorter than its screen. */
  readonly contentEnd?: number;
  /** How wide it came out: wider than its device scrolls sideways. */
  readonly contentWidth?: number;
  readonly parts: ReadonlyArray<PartMeasure>;
  readonly at: string;
}

/** How the page draws screens: raised when a change to it changes how a screen comes out, so every screen is measured again. */
const DRAWING = 5;

/** What a screen is drawn from, and how: a measure of another version is
 *  stale. Every part counts, since every part's CSS reaches every screen. */
export function versionOf(screen: Pick<Screen, "html" | "css" | "device" | "height" | "theme">, parts: ReadonlyArray<DesignPart>): string {
  const shared = [...parts].sort((left, other) => partKey(left.name).localeCompare(partKey(other.name))).map((part) => [partKey(part.name), part.html ?? "", part.css ?? ""]);
  const said = JSON.stringify([DRAWING, screen.html, screen.css ?? "", screen.device, screen.height ?? 0, screen.theme, shared]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < said.length; index++) hash = Math.imul(hash ^ said.charCodeAt(index), 0x01000193) >>> 0;
  return `${said.length.toString(36)}-${hash.toString(36)}`;
}

const MOST_PROBLEMS = 12;

/** What is wrong with how a screen came out, one line each; empty when it fits. */
export function problemsOf(screen: Pick<Screen, "device" | "height">, measure: ScreenMeasure): ReadonlyArray<string> {
  const device = DEVICES[screen.device];
  const shown = Math.max(device.height, screen.height ?? 0);
  const problems: string[] = [];
  if (measure.contentHeight > shown + 1) problems.push(`the page is ${Math.round(measure.contentHeight)} tall, the screen shows ${shown}: the last ${Math.round(measure.contentHeight - shown)} are cut off${screen.height ? "" : " (a longer page takes 'height')"}`);
  // a page drawn longer than it needs: said only of a 'height' asked for, never of the device's own
  if (screen.height && screen.height > device.height && measure.contentEnd && measure.contentEnd < shown - 80) problems.push(`the page ends at ${measure.contentEnd}, the screen is ${shown} tall: the last ${shown - measure.contentEnd} are empty (height ${Math.max(device.height, measure.contentEnd)} fits it)`);
  if (measure.contentWidth && measure.contentWidth > device.width + 1) problems.push(`the page is ${Math.round(measure.contentWidth)} wide, the ${screen.device} is ${device.width}: it scrolls sideways`);
  const named = (part: PartMeasure) => `${part.name}${part.label ? ` "${part.label}"` : ""}`;
  const found: string[] = [];
  for (const part of measure.parts) {
    if (part.squeezed) found.push(`${named(part)} is squeezed: its text wants ${part.squeezed} more wide`);
    if (part.outside) found.push(`${named(part)} sticks out of what holds it by ${part.outside}`);
    if (part.clipped) found.push(`${named(part)} is clipped by ${part.clipped} where what holds it hides overflow`);
    if (part.cut) found.push(`${named(part)} is below the end of the screen`);
  }
  problems.push(...found.slice(0, MOST_PROBLEMS));
  if (found.length > MOST_PROBLEMS) problems.push(`and ${found.length - MOST_PROBLEMS} more`);
  return problems;
}

/** A measured screen, as an AI reads it: its landmarks, indented by where
 *  they sit, each with its box. */
export function outlineOf(measure: ScreenMeasure, most = 200): ReadonlyArray<string> {
  const landmarks = measure.parts.filter((part) => part.landmark);
  const lines = landmarks.slice(0, most).map((part) => {
    const flags = [part.squeezed ? `squeezed ${part.squeezed}` : "", part.outside ? `sticks out ${part.outside}` : "", part.clipped ? `clipped ${part.clipped}` : "", part.cut ? "cut off" : ""].filter(Boolean);
    return `${"  ".repeat(part.depth ?? 0)}${part.part ? `<part ${part.part}> ` : ""}${part.name}${part.label ? ` "${part.label}"` : ""} ${Math.round(part.width)}×${Math.round(part.height)} @${Math.round(part.x)},${Math.round(part.y)}${flags.length > 0 ? `  ← ${flags.join(", ")}` : ""}`;
  });
  if (landmarks.length > most) lines.push(`… ${landmarks.length - most} more`);
  return lines;
}

/** What canvas pages say about who is on them, through Yjs awareness. */
/** A sticker says a person likes something on a canvas, does not, or says something about it. */
export type StickerKind = "like" | "dislike" | "comment";

/** The longest note a sticker carries. */
export const NOTE_MAX = 2000;

/** The element a sticker sits on, as the readback names it. */
export interface StickerElement {
  /** Child indexes from the page's body ("0.2.1"). */
  readonly path: string;
  readonly name: string;
  readonly label?: string;
  /** The shared part it is in. */
  readonly part?: string;
}

/** A sticker put on a proposal, a screen of it, or an element of that
 *  screen: what it sits on says what it means. Set once by whoever put it,
 *  taken off only by them; keyed by its id, so peers merge them whatever
 *  order they arrive in. */
export interface Sticker {
  readonly id: string;
  readonly kind: StickerKind;
  /** Why it is liked or not; a comment's text. */
  readonly note?: string;
  readonly by: CanvasAuthor;
  readonly color: string;
  readonly proposal: string;
  readonly screen?: string;
  readonly element?: StickerElement;
  /** The screen's version it was put on: a sticker on a screen since redrawn says so. */
  readonly version?: string;
  /** Where it sits, from the top left of its screen, or of its proposal. */
  readonly x: number;
  readonly y: number;
  readonly at: string;
}

/** What an AI is called on a canvas, however it reaches it: the page, or collagen's MCP tools. */
export const CANVAS_AGENT = "Agent";

/** What an AI on a canvas can be doing. */
export type AgentDoing = "reading" | "drawing" | "looking";

export interface CanvasPresence {
  readonly name: string;
  /** A CSS colour: the person's, and their AI's too. */
  readonly color: string;
  /** Set when this is a person's AI rather than the person. */
  readonly agent?: string;
  /** Where the pointer is, in canvas units; absent when off the canvas. */
  readonly cursor?: { readonly x: number; readonly y: number };
  /** What an AI is looking at, in canvas units. */
  readonly looking?: Box;
  /** What an AI is doing now, one word: where its cursor is says what to. */
  readonly doing?: AgentDoing;
}
