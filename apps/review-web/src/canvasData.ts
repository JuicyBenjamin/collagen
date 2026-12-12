// A canvas: design proposals laid out as flows, kept by collagen as a Yjs
// document (cli services/Canvases) and drawn by the canvas page
// (components/Canvas). This is what both sides agree on.
//
// A proposal is one take on a design, by one person: theirs are a column of
// their own on the canvas, labelled with their initial in the order they
// made them (B1, B2 for Benjamin; K1 for Kristian). A take can build on any
// others, anyone's, and mark what it took from them (data-from="K1"): that
// is all the history a canvas keeps. People look, pick what they like from
// any of them, and the next take builds on that, whenever it was made. Its
// screens are a flow: each a viewport of a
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
/** Parts the canvas's screens share, each under its own id. */
export const PARTS = "parts";
export const STICKERS = "stickers";
/** Each person's pick: the one of their proposals they stand behind, under their key. */
export const PICKS = "picks";

/** Who put something on a canvas: a person, or a person's AI. */
export interface CanvasAuthor {
  readonly name: string;
  /** The AI that did it for them, as collagen names it ("Claude Code"). */
  readonly agent?: string;
  /** The person's key: who they are, whatever they are called. Missing on
   *  what was drawn before keys were kept. */
  readonly key?: string;
  /** Their colour, as their cursor has it. */
  readonly color?: string;
}

/** One take on the design. */
export interface Proposal {
  readonly id: string;
  /** Its author's initial and its place among theirs: "B2". Kept as it was
   *  made; read as canvasView labels it. */
  readonly label: string;
  readonly title: string;
  /** What it tries, or what it takes from the proposals it builds on. */
  readonly note?: string;
  /** The proposals it builds on: their ids as kept, their labels as read
   *  (canvasView); kept by label before labels could change. */
  readonly basedOn: ReadonlyArray<string>;
  readonly by: CanvasAuthor;
  /** UTC, ISO 8601. */
  readonly at: string;
}

/** The canvas's own facts, in its document so they travel with it:
 *  "ticket", the id of the ticket it designs; "focusUntil" (UTC, ISO 8601)
 *  and "focusBy", while everyone works on their own. */
export const ABOUT = "about";

/** The one proposal of theirs a person stands behind. */
export interface DesignPick {
  readonly proposal: string;
  readonly by: CanvasAuthor;
  /** UTC, ISO 8601. */
  readonly at: string;
}

/** Time everyone draws on their own: each page shows a person only their
 *  own designs until it ends. */
export interface Focus {
  /** UTC, ISO 8601. */
  readonly until: string;
  /** Who started it. */
  readonly by: string;
}

/** The focus going on at 'now', if any. */
export const focusAt = (focus: Focus | undefined, now: Date): Focus | undefined => (focus && Date.parse(focus.until) > now.getTime() ? focus : undefined);

/** The picks the layout lines up: none while a focus goes on, when each
 *  person sees only their own column. */
export const picksShown = (picks: ReadonlyArray<DesignPick>, focus: Focus | undefined, now: Date): ReadonlyArray<DesignPick> => (focusAt(focus, now) ? [] : picks);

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
  /** Which part each <part name="…"> in it was drawn with, by the part's
   *  id: two parts of one name stay apart (canvasView). */
  readonly parts?: Readonly<Record<string, string>>;
  readonly by: CanvasAuthor;
  readonly at: string;
}

/** A part the canvas's screens share: written once, used in any screen as
 *  <part name="…">. Its CSS applies to every screen on the canvas, so a part
 *  with CSS and no HTML is the canvas's stylesheet. */
export interface DesignPart {
  /** How it is kept; parts kept before ids are kept under partKey(name). */
  readonly id?: string;
  readonly name: string;
  /** What <part name="…"> stands for; a <slot> in it takes what the <part> holds. */
  readonly html?: string;
  readonly css?: string;
  readonly by: CanvasAuthor;
  /** When it was last written. */
  readonly at: string;
  /** When it was first written: of two parts one name, the first keeps it. */
  readonly since?: string;
}

/** A part's name, whatever the case. */
export const partKey = (name: string) => name.trim().toLowerCase();

// --- one canvas out of what was drawn apart ---------------------------------
//
// Two people can draw on one canvas while apart, or two canvases can come
// together (a ticket's canvas, Canvases). The document merges everything by
// id; what people name stays theirs too: a proposal's label comes from whose
// it is and when it came, and of two parts given one name the first made
// keeps it and the other gets the next free one, the same on every peer
// whatever order things arrive in.

const madeFirst = (left: { readonly at: string; readonly id: string }, other: { readonly at: string; readonly id: string }) => left.at.localeCompare(other.at) || left.id.localeCompare(other.id);

// --- whose it is ----------------------------------------------------------

/** Who each thing is by, as one key: their key, or for what was drawn before
 *  keys were kept, the key their name has elsewhere on the canvas. */
export function whoseOf(proposals: ReadonlyArray<Proposal>): (by: CanvasAuthor) => string {
  const keyOfName = new Map<string, string>();
  for (const proposal of [...proposals].sort(madeFirst)) if (proposal.by.key && !keyOfName.has(proposal.by.name)) keyOfName.set(proposal.by.name, proposal.by.key);
  return (by) => by.key ?? keyOfName.get(by.name) ?? `name:${by.name}`;
}

/** A person with proposals on a canvas. */
export interface Drawer {
  readonly key: string;
  /** What they were called on their newest proposal. */
  readonly name: string;
  readonly color?: string;
  /** What their proposals' labels start with: their initial, or as much of
   *  their name as sets them apart from those who drew before them. */
  readonly prefix: string;
}

const capital = (letters: string) => letters.charAt(0).toUpperCase() + letters.slice(1).toLowerCase();

/** The people with proposals on a canvas, in the order they first drew. */
export function drawersOf(proposals: ReadonlyArray<Proposal>): ReadonlyArray<Drawer> {
  const whose = whoseOf(proposals);
  const found = new Map<string, { name: string; color?: string }>();
  for (const proposal of [...proposals].sort(madeFirst)) {
    const key = whose(proposal.by);
    const known = found.get(key);
    found.set(key, { name: proposal.by.name, ...((proposal.by.color ?? known?.color) ? { color: proposal.by.color ?? known?.color } : {}) });
  }
  const taken = new Set<string>();
  return [...found].map(([key, person]) => {
    const letters = [...person.name].filter((char) => /\p{L}/u.test(char)).join("") || "X";
    let prefix = "";
    for (let length = 1; length <= letters.length && (prefix === "" || taken.has(prefix)); length++) prefix = capital(letters.slice(0, length));
    while (taken.has(prefix)) prefix += "x";
    taken.add(prefix);
    return { key, ...person, prefix };
  });
}

/** Proposals labelled by whose they are and when they came (B1, B2, K1),
 *  and what they build on by those labels. */
function labelled(proposals: ReadonlyArray<Proposal>): ReadonlyArray<Proposal> {
  const whose = whoseOf(proposals);
  const prefix = new Map(drawersOf(proposals).map((drawer) => [drawer.key, drawer.prefix]));
  const ordered = [...proposals].sort(madeFirst);
  // what they build on was once kept by label: the first made under it
  const keeper = new Map<string, string>();
  for (const proposal of ordered) if (!keeper.has(proposal.label)) keeper.set(proposal.label, proposal.id);
  const counts = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const proposal of ordered) {
    const key = whose(proposal.by);
    const number = (counts.get(key) ?? 0) + 1;
    counts.set(key, number);
    labels.set(proposal.id, `${prefix.get(key)}${number}`);
  }
  return proposals.map((proposal) => ({
    ...proposal,
    label: labels.get(proposal.id)!,
    basedOn: proposal.basedOn.map((ref) => labels.get(ref) ?? labels.get(keeper.get(ref) ?? "") ?? ref),
  }));
}

/** Parts with a name each, and the names they had to give up, by id. */
function named(parts: ReadonlyArray<DesignPart>): { parts: ReadonlyArray<DesignPart>; renamed: ReadonlyMap<string, string> } {
  const ordered = [...parts].sort((left, other) => madeFirst({ at: left.since ?? left.at, id: left.id ?? "" }, { at: other.since ?? other.at, id: other.id ?? "" }));
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  for (const part of ordered) {
    let name = part.name;
    for (let number = 2; taken.has(partKey(name)); number++) name = `${part.name}-${number}`;
    taken.add(partKey(name));
    if (name !== part.name) renamed.set(part.id ?? "", name);
  }
  return { parts: parts.map((part) => (renamed.has(part.id ?? "") ? { ...part, name: renamed.get(part.id ?? "")! } : part)), renamed };
}

const PART_TAG = /(<part\b[^>]*?\bname\s*=\s*["']?)([^"'\s>]+)/gi;

/** A canvas as one: proposals and parts named apart, each screen drawn with
 *  the parts it was drawn with. What both collagen and the page read. */
export function canvasView(proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, parts: ReadonlyArray<DesignPart>): { proposals: ReadonlyArray<Proposal>; screens: ReadonlyArray<Screen>; parts: ReadonlyArray<DesignPart> } {
  const apart = named(parts);
  const nameOf = new Map(apart.parts.map((part) => [part.id ?? partKey(part.name), part.name]));
  return {
    proposals: labelled(proposals),
    screens:
      apart.renamed.size === 0
        ? screens
        : screens.map((screen) => {
            const bound = screen.parts;
            if (!bound) return screen;
            const html = screen.html.replace(PART_TAG, (whole, head: string, name: string) => {
              const id = bound[partKey(name)];
              const now = id ? nameOf.get(id) : undefined;
              return now && partKey(now) !== partKey(name) ? `${head}${now}` : whole;
            });
            return html === screen.html ? screen : { ...screen, html };
          }),
    parts: apart.parts,
  };
}

/** A screen as it is kept: each part it uses tied to the part of that name now. */
export function boundScreen(screen: Screen, parts: ReadonlyArray<DesignPart>): Screen {
  const used = [...new Set([...screen.html.matchAll(PART_TAG)].map((match) => partKey(match[2]!)))];
  const bound = Object.fromEntries(used.flatMap((name) => {
    const part = parts.find((each) => partKey(each.name) === name);
    return part ? [[name, part.id ?? partKey(part.name)]] : [];
  }));
  return Object.keys(bound).length === 0 ? screen : { ...screen, parts: bound };
}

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

/** A person's column: their name above, their proposals down it. */
export interface Column {
  readonly drawer: Drawer;
  readonly box: Box;
}

export interface Layout {
  /** Each person's pick, by their key: the proposal's id. */
  readonly picks: ReadonlyMap<string, string>;
  /** The row the picks stand on, side by side, once anyone has one. */
  readonly picksRow?: Box;
  readonly proposals: ReadonlyMap<string, Box>;
  /** The screen's viewport; its name sits SCREEN_HEAD above it. */
  readonly screens: ReadonlyMap<string, Box>;
  readonly columns: ReadonlyArray<Column>;
  readonly bounds: Box;
}

/** Above a person's column: their name. */
export const COLUMN_HEAD = 260;
/** Between one person's column and the next. */
export const COLUMN_GAP = 720;

/** Where every proposal and screen of a canvas goes: a column per person,
 *  in the order they first drew, their proposals down it in the order they
 *  made them, each one's screens left to right. A person's pick stands on
 *  one row with everyone else's: their column moves down until it does,
 *  what came before it above, what came after below. */
export function layoutOf(proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>, picks: ReadonlyArray<DesignPick> = []): Layout {
  const flows = new Map<string, Screen[]>();
  for (const screen of screens) flows.set(screen.proposal, [...(flows.get(screen.proposal) ?? []), screen]);
  const whose = whoseOf(proposals);
  const sizedOf = (proposal: Proposal) => {
    const flow = (flows.get(proposal.id) ?? []).sort((left, other) => left.order - other.order || left.at.localeCompare(other.at));
    const widths = flow.map((screen) => DEVICES[screen.device].width);
    const tallest = Math.max(0, ...flow.map((screen) => Math.max(DEVICES[screen.device].height, screen.height ?? 0)));
    return {
      proposal,
      flow,
      width: Math.max(widths.reduce((sum, width) => sum + width, 0) + SCREEN_GAP * Math.max(0, widths.length - 1), DEVICES.desktop.width),
      height: PROPOSAL_HEAD + SCREEN_HEAD + (tallest || DEVICES.desktop.height / 2),
    };
  };
  // a pick counts only on one of its person's own proposals, their latest pick
  const picked = new Map<string, string>();
  for (const pick of [...picks].sort((left, other) => left.at.localeCompare(other.at))) {
    const proposal = proposals.find((each) => each.id === pick.proposal);
    if (proposal && whose(proposal.by) === whose(pick.by)) picked.set(whose(pick.by), proposal.id);
  }
  const stacks = drawersOf(proposals).map((drawer) => {
    const theirs = proposals.filter((proposal) => whose(proposal.by) === drawer.key).sort(madeFirst).map(sizedOf);
    let down = 0;
    const tops = theirs.map((each) => {
      const top = down;
      down += each.height + PROPOSAL_GAP;
      return top;
    });
    const at = theirs.findIndex((each) => each.proposal.id === picked.get(drawer.key));
    return { drawer, theirs, tops, pickTop: at >= 0 ? tops[at]! : undefined, pickHeight: at >= 0 ? theirs[at]!.height : 0 };
  });
  const row = Math.max(0, ...stacks.flatMap((stack) => (stack.pickTop === undefined ? [] : [stack.pickTop])));
  const proposalBoxes = new Map<string, Box>();
  const screenBoxes = new Map<string, Box>();
  const columns: Column[] = [];
  let left = 0;
  let bottom = 0;
  let rowLeft: number | undefined;
  let rowRight = 0;
  for (const { drawer, theirs, tops, pickTop } of stacks) {
    const width = Math.max(DEVICES.desktop.width, ...theirs.map((each) => each.width));
    const shift = pickTop === undefined ? 0 : row - pickTop;
    if (pickTop !== undefined) {
      rowLeft ??= left;
      rowRight = left + width;
    }
    let top = COLUMN_HEAD + shift;
    for (const [index, { proposal, flow, width: proposalWidth, height }] of theirs.entries()) {
      top = COLUMN_HEAD + shift + tops[index]!;
      proposalBoxes.set(proposal.id, { x: left, y: top, width: proposalWidth, height });
      let screenLeft = left;
      for (const screen of flow) {
        const size = DEVICES[screen.device];
        screenBoxes.set(screen.id, { x: screenLeft, y: top + PROPOSAL_HEAD + SCREEN_HEAD, width: size.width, height: Math.max(size.height, screen.height ?? 0) });
        screenLeft += size.width + SCREEN_GAP;
      }
      top += height + PROPOSAL_GAP;
    }
    const height = top - PROPOSAL_GAP - shift;
    // its name at the top of the canvas with everyone else's, however far down its pick moved its designs
    columns.push({ drawer, box: { x: left, y: 0, width, height: shift + height } });
    bottom = Math.max(bottom, shift + height);
    left += width + COLUMN_GAP;
  }
  const rowHeight = Math.max(0, ...stacks.map((stack) => stack.pickHeight));
  return {
    picks: picked,
    ...(rowLeft !== undefined ? { picksRow: { x: rowLeft, y: COLUMN_HEAD + row, width: rowRight - rowLeft, height: rowHeight } } : {}),
    proposals: proposalBoxes,
    screens: screenBoxes,
    columns,
    bounds: { x: 0, y: 0, width: columns.length > 0 ? left - COLUMN_GAP : 0, height: bottom },
  };
}

/** The label a new proposal by them gets: their initial and its place among theirs. */
export function nextLabel(proposals: ReadonlyArray<Proposal>, by: CanvasAuthor, at: string): string {
  const coming: Proposal = { id: "\uffff", label: "", title: "", basedOn: [], by, at };
  return labelled([...proposals, coming]).at(-1)!.label;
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
