import { createChange, createViewport, css, definePrimitive, live, type Viewport } from "@ui-sdk/core";

// The canvas's behavior: an endless surface that pans and zooms
// (createViewport). Nothing on it moves by hand: where everything goes is
// worked out from the canvas (layoutOf). It reports where the pointer is, in
// canvas units, for the person's cursor. An agent draws on it through its
// actions (the agent key), which the page hands a browser's agent over
// WebMCP: each answers in text, or throws what is wrong.

type Point = { readonly x: number; readonly y: number };
type Bounds = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** What the canvas does for an agent; each answers in text, or what is wrong as text. */
export interface CanvasTools {
  readonly read: (allStickers: boolean) => string;
  readonly readScreen: (screen: string, design: boolean) => string;
  readonly propose: (input: unknown) => string;
  readonly setScreen: (input: unknown) => string;
  readonly setPart: (input: unknown) => string;
  readonly readPart: (name: string) => string;
  readonly placeSticker: (input: unknown) => string;
  readonly removeSticker: (input: unknown) => string;
  /** Makes the person's pick ("B2"), or takes it back with null. */
  readonly pick: (label: string | null) => string;
  /** Starts a focus for some minutes, or ends it with null. */
  readonly focus: (minutes: number | null) => string;
  /** Where the picks stand, in canvas units, or why there is no row. */
  readonly picksBox: () => Bounds | string;
  /** Where a screen is, in canvas units, or what is wrong. */
  readonly boxOf: (screen: string) => Bounds | string;
  readonly howToDraw: () => string;
}

const answer = (said: string) => {
  if (said.startsWith("failed: ")) throw new Error(said.slice("failed: ".length));
  return said;
};

type BoardOptions = {
  /** What fit shows: everything on the canvas, in canvas units. */
  bounds: Bounds;
  onViewportChange?: (viewport: Viewport) => void;
  onPointer?: (point: Point | null) => void;
  tools?: CanvasTools;
};

export const board = definePrimitive({
  name: "canvas-board",
  options: { bounds: "value", onViewportChange: "callback", onPointer: "callback", tools: "value" },
  state: (_options: BoardOptions) => ({
    viewport: { x: 120, y: 120, zoom: 0.25 } as Viewport,
  }),
  live: ["viewport"],
  api: (context) => {
    const change = createChange(context);
    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("root"),
      minZoom: () => 0.02,
      maxZoom: () => 2,
      set: (value, details) => change("viewport", value, details),
    });
    const fitAll = () => {
      const bounds = context.options().bounds;
      if (bounds.width === 0 || bounds.height === 0) return viewport.setViewport({ x: 120, y: 120, zoom: 0.25 });
      viewport.fit(
        { left: bounds.x, top: bounds.y, right: bounds.x + bounds.width, bottom: bounds.y + bounds.height },
        { padding: { top: 72, right: 48, bottom: 48, left: 48 } },
      );
    };
    const pointer = (event: PointerEvent | null) => context.options().onPointer?.(event ? viewport.toCanvas(event.clientX, event.clientY) : null);
    const tools = () => {
      const held = context.options().tools;
      if (!held) throw new Error("the canvas is still loading");
      return held;
    };
    return {
      viewport,
      fitAll,
      pointer,
      /** What is on the canvas, and how to draw on it; stickers on the newest proposal, or every one's with allStickers. */
      readCanvas: (allStickers?: boolean) => answer(tools().read(allStickers === true)),
      /** How a screen is written: HTML and CSS, and the parts screens share. */
      howToDraw: () => tools().howToDraw(),
      /** How one screen came out ("A/Home"): what is wrong, then its landmarks as measured; with design, its HTML and CSS. */
      readScreen: (screen: string, design?: boolean) => answer(tools().readScreen(screen, design === true)),
      /** Draws a new proposal: { title, note?, basedOn?, screens: [{ name, device?, theme?, height?, html?, css?, rough? }] }; a screen with no html is an outline, drawn after with setScreen. What your user said in the chat about a design goes on the canvas first: placeSticker, in their words. */
      proposeDesign: (input: unknown) => answer(tools().propose(input)),
      /** Draws, redraws or edits one screen of a proposal: { proposal, name, device?, theme?, height?, position?, html?, css?, edits?: [{ find, replace, in? }], rough?: its general shapes only, shown blurred until drawn without }. */
      setScreen: (input: unknown) => answer(tools().setScreen(input)),
      /** Writes or changes a part the screens share: { name, html?, css?, edits? }. */
      setPart: (input: unknown) => answer(tools().setPart(input)),
      /** A shared part as it is written, and how many screens use it. */
      readPart: (name: string) => answer(tools().readPart(name)),
      /** Puts a sticker for the person: { kind: like | dislike | comment, on: "A" or "A/Home", element?: an id, part, how it is written or its text, as readScreen lists it, note?: a comment's text, or why they like it or not (on their like there already, its reason) }. */
      placeSticker: (input: unknown) => answer(tools().placeSticker(input)),
      /** Takes off the person's stickers at a place: { on, element?, kind? }. */
      removeSticker: (input: unknown) => answer(tools().removeSticker(input)),
      /** Makes your person's pick: one of their own proposals ("B2"), the one they stand behind; null takes it back. Picks stand side by side on one row. */
      pickDesign: (proposal: string | null) => answer(tools().pick(proposal)),
      /** Starts a focus: for 'minutes' (10 if not given), every page shows each person only their own designs. null ends it. Only when your person says so. */
      focusCanvas: (minutes?: number | null) => answer(tools().focus(minutes === null ? null : (minutes ?? 10))),
      /** Brings the picks into view, side by side. */
      showPicks: () => {
        const box = tools().picksBox();
        if (typeof box === "string") throw new Error(box);
        viewport.fit({ left: box.x - 160, top: box.y - 96, right: box.x + box.width + 160, bottom: box.y + box.height + 112 }, { padding: { top: 72, right: 48, bottom: 48, left: 48 } });
        return "showing the picks";
      },
      /** Brings a screen into view ("A/Home"). */
      showScreen: (screen: string) => {
        const box = tools().boxOf(screen);
        if (typeof box === "string") throw new Error(box);
        viewport.fit({ left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height }, { padding: { top: 72, right: 48, bottom: 48, left: 48 } });
        return `showing ${screen}`;
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({ tabindex: "0", role: "application", style: css({ overflow: "clip", "touch-action": "none" }) }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        // anywhere on the surface pans, screens included: they are pictures; buttons and what is marked data-no-pan are used
        pointerdown: (event, { api }) => {
          if (!(event.target instanceof Element && event.target.closest("button, [data-no-pan]"))) api.viewport.pointerdown(event);
        },
        pointermove: (event, { api }) => api.pointer(event),
        pointerleave: (_event, { api }) => api.pointer(null),
        keydown: (event, { api }) => api.viewport.keydown(event),
      },
      bind: (element, { api }) => api.viewport.bindPan(element),
    }),
    world: slot({
      attrs: () => ({ class: "canvas-world", style: css({ "pointer-events": "none" }) }),
      live: live((state, { api }) => ({ style: api.viewport.style(state) })),
    }),
    fit: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.fitAll() }),
    showPicks: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.showPicks() }),
    zoomIn: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(1.25) }),
    zoomOut: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(0.8) }),
    zoomReset: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomTo(1) }),
  }),
  agent: { actions: ["readCanvas", "howToDraw", "readScreen", "proposeDesign", "setScreen", "setPart", "readPart", "placeSticker", "removeSticker", "pickDesign", "focusCanvas", "showPicks", "showScreen", "fitAll"] },
});
