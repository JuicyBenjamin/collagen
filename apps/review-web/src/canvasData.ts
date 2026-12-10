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
// screens say how they follow on. Where everything goes is worked out from
// the canvas alone (layoutOf), the same on every page and in collagen, so a
// canvas is never arranged by hand.

/** The Yjs maps on a canvas's document. */
export const PROPOSALS = "proposals";
export const SCREENS = "screens";
/** How each screen came out, as a page measured it: what an AI reads back. */
export const MEASURES = "measures";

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

export type Device = "desktop" | "tablet" | "mobile";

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
  readonly tree: DesignNode;
  readonly by: CanvasAuthor;
  readonly at: string;
}

/** CSS for one part of a design: property names in camelCase or kebab-case. */
export type DesignStyle = Readonly<Record<string, string | number>>;

export const ICONS = [
  "home",
  "search",
  "menu",
  "play",
  "bell",
  "user",
  "thumbs-up",
  "thumbs-down",
  "share",
  "more",
  "upload",
  "clock",
  "fire",
  "library",
  "history",
  "settings",
  "chevron-right",
  "close",
  "mic",
  "plus",
  "heart",
  "comment",
  "filter",
  "download",
] as const;
export type IconName = (typeof ICONS)[number];

interface Part {
  readonly style?: DesignStyle;
  /** A name for the part, so a readback or an edit can point at it ("tab-bar"). */
  readonly id?: string;
}

export type DesignNode =
  | (Part & {
      readonly type: "frame";
      readonly direction?: "row" | "column";
      /** A grid of this many equal columns instead of a row or column. */
      readonly columns?: number;
      readonly gap?: number;
      readonly padding?: number | string;
      readonly align?: "start" | "center" | "end" | "stretch";
      readonly justify?: "start" | "center" | "end" | "between";
      readonly width?: number | string;
      readonly height?: number | string;
      /** Takes the room left in its row or column. */
      readonly grow?: boolean;
      readonly fill?: string;
      readonly border?: string;
      readonly radius?: number;
      readonly scroll?: boolean;
      readonly children: ReadonlyArray<DesignNode>;
    })
  | (Part & { readonly type: "heading"; readonly text: string; readonly level?: 1 | 2 | 3 | 4 })
  | (Part & { readonly type: "text"; readonly text: string; readonly size?: "xs" | "sm" | "md" | "lg" | "xl"; readonly weight?: "normal" | "medium" | "bold"; readonly muted?: boolean; readonly lines?: number })
  | (Part & { readonly type: "button"; readonly text?: string; readonly icon?: IconName; readonly variant?: "primary" | "secondary" | "ghost" })
  | (Part & { readonly type: "input"; readonly label?: string; readonly placeholder?: string; readonly value?: string; readonly icon?: IconName })
  | (Part & { readonly type: "textarea"; readonly label?: string; readonly placeholder?: string })
  | (Part & { readonly type: "switch"; readonly label: string; readonly checked?: boolean })
  | (Part & { readonly type: "checkbox"; readonly label: string; readonly checked?: boolean })
  | (Part & { readonly type: "slider"; readonly label: string; readonly value?: number; readonly min?: number; readonly max?: number })
  | (Part & { readonly type: "tabs"; readonly label: string; readonly tabs: ReadonlyArray<string>; readonly selected?: number })
  | (Part & { readonly type: "separator" })
  | (Part & { readonly type: "icon"; readonly name: IconName; readonly size?: number })
  | (Part & { readonly type: "avatar"; readonly name: string; readonly size?: number })
  | (Part & { readonly type: "image"; readonly label: string; readonly ratio?: string; readonly height?: number; readonly width?: number | string; readonly duration?: string })
  | (Part & { readonly type: "badge"; readonly text: string })
  | (Part & { readonly type: "chips"; readonly items: ReadonlyArray<string>; readonly selected?: number });

export type DesignType = DesignNode["type"];

/** Every part, with what it takes: what an AI is told, and what is checked. */
export const DESIGN_PARTS: Readonly<Record<DesignType, string>> = {
  frame:
    "a box holding children: direction row|column (column if left out), or columns N for a grid; gap (0 if left out), padding, align start|center|end|stretch, justify start|center|end|between, width, height, grow (takes the room left), fill (background), border (CSS, or \"line\"), radius, scroll (cuts off what overflows)",
  heading: "text, level 1-4",
  text: "text, size xs|sm|md|lg|xl, weight normal|medium|bold, muted, lines (clamps it)",
  button: "text and/or icon, variant primary|secondary|ghost",
  input: "label, placeholder, value, icon (a search box: icon search)",
  textarea: "label, placeholder",
  switch: "label, checked",
  checkbox: "label, checked",
  slider: "label, value, min, max",
  tabs: "label, tabs: [names], selected (index)",
  separator: "a line",
  icon: `name (${ICONS.join(", ")}), size`,
  avatar: "name (its initial is shown), size",
  image: "a picture or video still, drawn as a placeholder: label, ratio (\"16:9\"), or height and width; duration (\"12:04\") marks a video",
  badge: "text",
  chips: "items: [names], selected (index): a row of filter chips",
};

const MAX_NODES = 1500;
const MAX_DEPTH = 16;

/** What is wrong with a design an AI sent, or null when it can be drawn. */
export function designProblem(value: unknown): string | null {
  let count = 0;
  const check = (node: unknown, at: string, depth: number): string | null => {
    if (++count > MAX_NODES) return `more than ${MAX_NODES} parts`;
    if (depth > MAX_DEPTH) return `${at}: nested deeper than ${MAX_DEPTH}`;
    if (typeof node !== "object" || node === null || Array.isArray(node)) return `${at}: not an object`;
    const part = node as Record<string, unknown>;
    const type = part["type"];
    if (typeof type !== "string" || !(type in DESIGN_PARTS)) return `${at}: type must be one of ${Object.keys(DESIGN_PARTS).join(", ")}`;
    if (part["id"] !== undefined && typeof part["id"] !== "string") return `${at}.id: a name`;
    const style = part["style"];
    if (style !== undefined && (typeof style !== "object" || style === null || Array.isArray(style) || Object.values(style).some((each) => typeof each !== "string" && typeof each !== "number")))
      return `${at}.style: an object of CSS values`;
    const text = (key: string) => (typeof part[key] === "string" ? null : `${at}.${key}: a string`);
    const strings = (key: string) => (Array.isArray(part[key]) && (part[key] as unknown[]).every((each) => typeof each === "string") ? null : `${at}.${key}: a list of strings`);
    const icon = (key: string) => (part[key] === undefined || (ICONS as ReadonlyArray<unknown>).includes(part[key]) ? null : `${at}.${key}: one of ${ICONS.join(", ")}`);
    switch (type as DesignType) {
      case "frame": {
        const children = part["children"];
        if (!Array.isArray(children)) return `${at}.children: a list`;
        for (const [index, child] of children.entries()) {
          const problem = check(child, `${at}.children[${index}]`, depth + 1);
          if (problem) return problem;
        }
        return null;
      }
      case "heading":
      case "text":
      case "badge":
        return text("text");
      case "button":
        return part["text"] === undefined && part["icon"] === undefined ? `${at}: a button needs text or an icon` : icon("icon");
      case "input":
        return icon("icon");
      case "textarea":
      case "separator":
        return null;
      case "switch":
      case "checkbox":
      case "slider":
        return text("label");
      case "tabs":
        return text("label") ?? strings("tabs");
      case "chips":
        return strings("items");
      case "icon":
        return part["name"] === undefined ? `${at}.name: an icon` : icon("name");
      case "avatar":
        return text("name");
      case "image":
        return text("label");
    }
  };
  return check(value, "design", 0);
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

export interface Layout {
  readonly proposals: ReadonlyMap<string, Box>;
  /** The screen's viewport; its name sits SCREEN_HEAD above it. */
  readonly screens: ReadonlyMap<string, Box>;
  readonly bounds: Box;
}

/** Where every proposal and screen of a canvas goes: proposals top to
 *  bottom in the order they were made, each one's screens left to right. */
export function layoutOf(proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>): Layout {
  const proposalBoxes = new Map<string, Box>();
  const screenBoxes = new Map<string, Box>();
  const flows = new Map<string, Screen[]>();
  for (const screen of screens) flows.set(screen.proposal, [...(flows.get(screen.proposal) ?? []), screen]);
  let top = 0;
  let right = 0;
  for (const proposal of [...proposals].sort((left, other) => left.at.localeCompare(other.at) || left.id.localeCompare(other.id))) {
    const flow = (flows.get(proposal.id) ?? []).sort((left, other) => left.order - other.order || left.at.localeCompare(other.at));
    const screensTop = top + PROPOSAL_HEAD + SCREEN_HEAD;
    let left = 0;
    let tallest = 0;
    for (const screen of flow) {
      const size = DEVICES[screen.device];
      const height = Math.max(size.height, screen.height ?? 0);
      screenBoxes.set(screen.id, { x: left, y: screensTop, width: size.width, height });
      left += size.width + SCREEN_GAP;
      tallest = Math.max(tallest, height);
    }
    const width = Math.max(left - SCREEN_GAP, DEVICES.desktop.width);
    const height = PROPOSAL_HEAD + SCREEN_HEAD + (tallest || DEVICES.desktop.height / 2);
    proposalBoxes.set(proposal.id, { x: 0, y: top, width, height });
    right = Math.max(right, width);
    top += height + PROPOSAL_GAP;
  }
  return { proposals: proposalBoxes, screens: screenBoxes, bounds: { x: 0, y: 0, width: right, height: Math.max(0, top - PROPOSAL_GAP) } };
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
  const stem = [...new Set(basedOn.map((label) => label.replace(/\d+$/, "")))].join("");
  for (let number = 1; ; number++) if (!taken.has(`${stem}${number}`)) return `${stem}${number}`;
}

// --- how a screen came out ---------------------------------------------------

/** One part of a drawn screen, measured: its box in the screen, in canvas
 *  units, and what is wrong with how it came out. */
export interface PartMeasure {
  /** Where it is in the design: child indexes from the root, "0.2.1"; the root is "". */
  readonly path: string;
  readonly type: DesignType;
  readonly id?: string;
  /** Its text, or what it shows, cut short. */
  readonly label?: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Text that wants more room than it got. */
  readonly squeezed?: number;
  /** How far it reaches past the part holding it. */
  readonly outside?: number;
  /** Below the end of the screen: cut off. */
  readonly cut?: boolean;
}

export interface ScreenMeasure {
  /** The screen as it was when measured (versionOf): another is stale. */
  readonly version: string;
  /** How tall the design came out, whatever the screen shows of it. */
  readonly contentHeight: number;
  readonly parts: ReadonlyArray<PartMeasure>;
  readonly at: string;
}

/** How the page draws designs: raised when a change to it changes how a screen comes out, so every screen is measured again. */
const DRAWING = 3;

/** What a screen is drawn from, and how: a measure of another version is stale. */
export function versionOf(screen: Pick<Screen, "tree" | "device" | "height" | "theme">): string {
  const said = JSON.stringify([DRAWING, screen.tree, screen.device, screen.height ?? 0, screen.theme]);
  let hash = 0x811c9dc5;
  for (let index = 0; index < said.length; index++) hash = Math.imul(hash ^ said.charCodeAt(index), 0x01000193) >>> 0;
  return `${said.length.toString(36)}-${hash.toString(36)}`;
}

/** What is wrong with how a screen came out, one line each; empty when it fits. */
export function problemsOf(screen: Pick<Screen, "device" | "height">, measure: ScreenMeasure): ReadonlyArray<string> {
  const shown = Math.max(DEVICES[screen.device].height, screen.height ?? 0);
  const problems: string[] = [];
  if (measure.contentHeight > shown + 1) problems.push(`content is ${Math.round(measure.contentHeight)} tall, the screen shows ${shown}: the last ${Math.round(measure.contentHeight - shown)} are cut off${screen.height ? "" : " (a longer page takes 'height')"}`);
  const named = (part: PartMeasure) => `${part.type}${part.id ? ` #${part.id}` : ""}${part.label ? ` "${part.label}"` : ""} at ${part.path || "root"}`;
  for (const part of measure.parts) {
    if (part.squeezed) problems.push(`${named(part)} is squeezed: its content wants ${part.squeezed} more wide`);
    if (part.outside) problems.push(`${named(part)} sticks out of the part holding it by ${part.outside}`);
  }
  // a cut part is named once: not again for each part inside it
  const cutPaths = new Set(measure.parts.filter((part) => part.cut).map((part) => part.path));
  const holderOf = (path: string) => (path === "" ? null : path.includes(".") ? path.slice(0, path.lastIndexOf(".")) : "");
  const cut = measure.parts.filter((part) => {
    const holder = holderOf(part.path);
    return part.cut && !(holder !== null && cutPaths.has(holder));
  });
  for (const part of cut.slice(0, 6)) problems.push(`${named(part)} is below the end of the screen`);
  if (cut.length > 6) problems.push(`and ${cut.length - 6} more parts below the end`);
  return problems;
}

/** A measured screen, as an AI reads it: every part, indented by where it
 *  sits, with its box and anything wrong with it. */
export function outlineOf(measure: ScreenMeasure, most = 300): ReadonlyArray<string> {
  const lines = measure.parts.slice(0, most).map((part) => {
    const depth = part.path === "" ? 0 : part.path.split(".").length;
    const flags = [part.squeezed ? `squeezed ${part.squeezed}` : "", part.outside ? `sticks out ${part.outside}` : "", part.cut ? "cut off" : ""].filter(Boolean);
    return `${"  ".repeat(depth)}${part.type}${part.id ? ` #${part.id}` : ""}${part.label ? ` "${part.label}"` : ""} ${Math.round(part.width)}×${Math.round(part.height)} @${Math.round(part.x)},${Math.round(part.y)}${flags.length > 0 ? `  ← ${flags.join(", ")}` : ""}`;
  });
  if (measure.parts.length > most) lines.push(`… ${measure.parts.length - most} more parts`);
  return lines;
}

/** What canvas pages say about who is on them, through Yjs awareness. */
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
  /** What an AI is doing, in a few words. */
  readonly doing?: string;
}
