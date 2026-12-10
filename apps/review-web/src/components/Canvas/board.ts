import { createChange, createViewport, css, definePrimitive, live, type Viewport } from "@ui-sdk/core";

// The canvas's behavior: an endless surface that pans and zooms
// (createViewport). Nothing on it moves by hand: where everything goes is
// worked out from the canvas (layoutOf). It reports where the pointer is, in
// canvas units, for the person's cursor.

type Point = { readonly x: number; readonly y: number };
type Bounds = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

type BoardOptions = {
  /** What fit shows: everything on the canvas, in canvas units. */
  bounds: Bounds;
  onViewportChange?: (viewport: Viewport) => void;
  onPointer?: (point: Point | null) => void;
};

export const board = definePrimitive({
  name: "canvas-board",
  options: { bounds: "value", onViewportChange: "callback", onPointer: "callback" },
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
    return { viewport, fitAll, pointer };
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({ tabindex: "0", role: "application", style: css({ position: "relative", overflow: "clip", "touch-action": "none" }) }),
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
      attrs: () => ({ style: css({ position: "absolute", left: "0", top: "0", "pointer-events": "none" }) }),
      live: live((state, { api }) => ({ style: api.viewport.style(state) })),
    }),
    fit: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.fitAll() }),
    zoomIn: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(1.25) }),
    zoomOut: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(0.8) }),
  }),
});
