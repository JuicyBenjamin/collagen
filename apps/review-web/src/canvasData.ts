// A canvas: designs laid out side by side on an endless surface, kept by
// collagen as a Yjs document (cli services/Canvases) and drawn by the canvas
// page (components/Canvas). This is what both sides agree on: what one
// element on it is, and the small vocabulary of parts a design is built
// from. The page draws every part with ui-sdk components; an AI sends a
// design as data in this shape, never markup.

/** The Yjs map on a canvas's document that holds its elements, by id. */
export const ELEMENTS = "elements";

/** Who put something on a canvas: a person, or a person's AI. */
export interface CanvasAuthor {
  readonly name: string;
  /** The AI that did it for them, as collagen names it ("Claude Code"). */
  readonly agent?: string;
}

/** One design on a canvas, at its place in canvas units. */
export interface CanvasElement {
  readonly id: string;
  readonly title: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly tree: DesignNode;
  readonly by: CanvasAuthor;
  /** UTC, ISO 8601. */
  readonly at: string;
}

/** CSS for one part of a design: property names in camelCase or kebab-case. */
export type DesignStyle = Readonly<Record<string, string | number>>;

export type DesignNode =
  | { readonly type: "frame"; readonly direction?: "row" | "column"; readonly gap?: number; readonly padding?: number; readonly align?: "start" | "center" | "end" | "stretch"; readonly children: ReadonlyArray<DesignNode>; readonly style?: DesignStyle }
  | { readonly type: "heading"; readonly text: string; readonly level?: 1 | 2 | 3 | 4; readonly style?: DesignStyle }
  | { readonly type: "text"; readonly text: string; readonly style?: DesignStyle }
  | { readonly type: "button"; readonly text: string; readonly variant?: "primary" | "secondary" | "ghost"; readonly style?: DesignStyle }
  | { readonly type: "input"; readonly label: string; readonly placeholder?: string; readonly value?: string; readonly kind?: "text" | "email" | "password" | "search"; readonly style?: DesignStyle }
  | { readonly type: "textarea"; readonly label: string; readonly placeholder?: string; readonly style?: DesignStyle }
  | { readonly type: "switch"; readonly label: string; readonly checked?: boolean; readonly style?: DesignStyle }
  | { readonly type: "checkbox"; readonly label: string; readonly checked?: boolean; readonly style?: DesignStyle }
  | { readonly type: "slider"; readonly label: string; readonly value?: number; readonly min?: number; readonly max?: number; readonly style?: DesignStyle }
  | { readonly type: "tabs"; readonly label: string; readonly tabs: ReadonlyArray<{ readonly label: string; readonly children: ReadonlyArray<DesignNode> }>; readonly style?: DesignStyle }
  | { readonly type: "separator"; readonly style?: DesignStyle }
  | { readonly type: "image"; readonly alt: string; readonly height?: number; readonly style?: DesignStyle };

export type DesignType = DesignNode["type"];

/** Every part, with what it takes: what an AI is told, and what is checked. */
export const DESIGN_PARTS: Readonly<Record<DesignType, string>> = {
  frame: "a box holding children: direction row|column, gap, padding, align start|center|end|stretch",
  heading: "text, level 1-4",
  text: "text",
  button: "text, variant primary|secondary|ghost",
  input: "label, placeholder, value, kind text|email|password|search",
  textarea: "label, placeholder",
  switch: "label, checked",
  checkbox: "label, checked",
  slider: "label, value, min, max",
  tabs: "label, tabs: [{ label, children }]",
  separator: "nothing",
  image: "a placeholder for a picture: alt, height",
};

const MAX_NODES = 400;
const MAX_DEPTH = 12;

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
    const style = part["style"];
    if (style !== undefined && (typeof style !== "object" || style === null || Array.isArray(style) || Object.values(style).some((each) => typeof each !== "string" && typeof each !== "number")))
      return `${at}.style: an object of CSS values`;
    const text = (key: string) => (typeof part[key] === "string" ? null : `${at}.${key}: a string`);
    const children = (list: unknown, where: string) => {
      if (!Array.isArray(list)) return `${where}: a list`;
      for (const [index, child] of list.entries()) {
        const problem = check(child, `${where}[${index}]`, depth + 1);
        if (problem) return problem;
      }
      return null;
    };
    switch (type as DesignType) {
      case "frame":
        return children(part["children"], `${at}.children`);
      case "heading":
      case "text":
      case "button":
        return text("text");
      case "input":
      case "textarea":
      case "switch":
      case "checkbox":
      case "slider":
        return text("label");
      case "tabs": {
        const tabs = part["tabs"];
        if (!Array.isArray(tabs) || tabs.length === 0) return `${at}.tabs: a list of { label, children }`;
        for (const [index, tab] of tabs.entries()) {
          if (typeof tab !== "object" || tab === null || typeof (tab as Record<string, unknown>)["label"] !== "string") return `${at}.tabs[${index}].label: a string`;
          const problem = children((tab as Record<string, unknown>)["children"], `${at}.tabs[${index}].children`);
          if (problem) return problem;
        }
        return text("label");
      }
      case "image":
        return text("alt");
      case "separator":
        return null;
    }
  };
  return check(value, "design", 0);
}

/** What a canvas page says about who is on it, through Yjs awareness. */
export interface CanvasPresence {
  readonly name: string;
  /** A CSS colour: the person's, and their AI's too. */
  readonly color: string;
  /** Set when this is a person's AI rather than the person. */
  readonly agent?: string;
  /** Where the pointer is, in canvas units; absent when off the canvas. */
  readonly cursor?: { readonly x: number; readonly y: number };
  /** What an AI is looking at, in canvas units. */
  readonly looking?: { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  /** What an AI is doing, in a few words. */
  readonly doing?: string;
}
