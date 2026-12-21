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
  readonly readFrame: (frame: string, source: boolean) => string;
  readonly drawRow: (input: unknown) => string;
  readonly setFrame: (input: unknown) => string;
  readonly setPart: (input: unknown) => string;
  readonly readPart: (name: string) => string;
  readonly placeSticker: (input: unknown) => string;
  readonly removeSticker: (input: unknown) => string;
  /** Makes the person's favorite ("B2"), or takes it back with null. */
  readonly favorite: (label: string | null) => string;
  /** Makes a row final ("B2"), or clears it with null: only for whoever the canvas's ticket is assigned to. */
  readonly final: (label: string | null) => Promise<string>;
  /** Starts a focus for some minutes, or ends it with null. */
  readonly focus: (minutes: number | null) => string;
  /** Where the favorites stand, in canvas units, or why there are none. */
  readonly favoritesBox: () => Bounds | string;
  /** Where a frame is, in canvas units, or what is wrong. */
  readonly boxOf: (frame: string) => Bounds | string;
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
      /** What is on the canvas, and how to draw on it; stickers on the newest row, or every one's with allStickers. */
      readCanvas: (allStickers?: boolean) => answer(tools().read(allStickers === true)),
      /** How a frame is written: HTML and CSS, and the parts frames share. */
      howToDraw: () => tools().howToDraw(),
      /** How one frame came out ("A/Home"): what is wrong, then its landmarks as measured; with source, its HTML and CSS. */
      readFrame: (frame: string, source?: boolean) => answer(tools().readFrame(frame, source === true)),
      /** Draws a new row: { title, note?, basedOn?, frames: [{ name, device?, theme?, height?, html?, css?, rough? }] }; a frame with no html is an outline, drawn after with setFrame. What your user said in the chat about a row goes on the canvas first: placeSticker, in their words. */
      drawRow: (input: unknown) => answer(tools().drawRow(input)),
      /** Draws, redraws or edits one frame of a row: { row, name, device?, theme?, height?, position?, html?, css?, edits?: [{ find, replace, in? }], rough?: its general shapes only, shown blurred until drawn without }. */
      setFrame: (input: unknown) => answer(tools().setFrame(input)),
      /** Writes or changes a part the frames share: { name, html?, css?, edits? }. */
      setPart: (input: unknown) => answer(tools().setPart(input)),
      /** A shared part as it is written, and how many frames use it. */
      readPart: (name: string) => answer(tools().readPart(name)),
      /** Puts a sticker for the person: { kind: upvote | downvote | comment, target: "A" or "A/Home", element?: an id, part, how it is written or its text, as readFrame lists it, reason?: a comment's text, or why they upvote or downvote it (on their vote there already, its reason) }. */
      placeSticker: (input: unknown) => answer(tools().placeSticker(input)),
      /** Removes the person's stickers at a place: { target, element?, kind? }. */
      removeSticker: (input: unknown) => answer(tools().removeSticker(input)),
      /** Makes your user's favorite: one of their own rows ("B2"), the one they stand behind; null takes it back. Favorites stand side by side. */
      setFavorite: (row: string | null) => answer(tools().favorite(row)),
      /** Makes a row final ("B2"), the one that gets built; null clears it. Only for whoever the canvas's ticket is assigned to, when they say which. */
      setFinal: async (row: string | null) => answer(await tools().final(row)),
      /** Turns on focus mode: for 'minutes' (10 if not given), every page hides everyone else's rows from each person. null ends it. Only when your user says so. */
      setFocusMode: (minutes?: number | null) => answer(tools().focus(minutes === null ? null : (minutes ?? 10))),
      /** Brings the favorites into view, side by side. */
      showFavorites: () => {
        const box = tools().favoritesBox();
        if (typeof box === "string") throw new Error(box);
        viewport.fit({ left: box.x - 160, top: box.y - 96, right: box.x + box.width + 160, bottom: box.y + box.height + 112 }, { padding: { top: 72, right: 48, bottom: 48, left: 48 } });
        return "showing the favorites";
      },
      /** Brings a frame into view ("A/Home"). */
      showFrame: (frame: string) => {
        const box = tools().boxOf(frame);
        if (typeof box === "string") throw new Error(box);
        viewport.fit({ left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height }, { padding: { top: 72, right: 48, bottom: 48, left: 48 } });
        return `showing ${frame}`;
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({ tabindex: "0", role: "application", style: css({ overflow: "clip", "touch-action": "none" }) }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        // anywhere on the surface pans, frames included: they are pictures; buttons and what is marked data-no-pan are used
        pointerdown: (event, { api }) => {
          if (!(event.target instanceof Element && event.target.closest("button, [data-no-pan]"))) api.viewport.pointerdown(event);
        },
        pointermove: (event, { api }) => api.pointer(event),
        pointerleave: (_event, { api }) => api.pointer(null),
        keydown: (event, { api }) => api.viewport.keydown(event),
      },
      bind: (element, { api }) => {
        const stopPan = api.viewport.bindPan(element);
        // ⌘/Ctrl + and − zoom the canvas, wherever focus is: left to the
        // browser they zoom the page, which it keeps for the site, and every
        // sticker, comment and the grid stay big on every canvas. ⌘/Ctrl 0
        // still reaches the browser, so a page zoomed before goes back too.
        const zoomKey = (event: KeyboardEvent) => {
          if (!(event.metaKey || event.ctrlKey) || event.altKey || event.defaultPrevented) return;
          if (event.key === "0") return void api.viewport.zoomTo(1);
          const factor = event.key === "+" || event.key === "=" ? 1.25 : event.key === "-" || event.key === "_" ? 0.8 : undefined;
          if (factor === undefined) return;
          event.preventDefault();
          api.viewport.zoomBy(factor);
        };
        element.ownerDocument.addEventListener("keydown", zoomKey);
        return () => {
          stopPan();
          element.ownerDocument.removeEventListener("keydown", zoomKey);
        };
      },
    }),
    world: slot({
      attrs: () => ({ class: "canvas-world", style: css({ "pointer-events": "none" }) }),
      live: live((state, { api }) => ({ style: api.viewport.style(state) })),
    }),
    fit: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.fitAll() }),
    showFavorites: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.showFavorites() }),
    zoomIn: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(1.25) }),
    zoomOut: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(0.8) }),
    zoomReset: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomTo(1) }),
  }),
  agent: { actions: ["readCanvas", "howToDraw", "readFrame", "drawRow", "setFrame", "setPart", "readPart", "placeSticker", "removeSticker", "setFavorite", "setFinal", "setFocusMode", "showFavorites", "showFrame", "fitAll"] },
});
