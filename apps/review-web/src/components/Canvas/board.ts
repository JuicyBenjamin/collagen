import { createChange, createMove, createViewport, css, definePrimitive, live, type MoveDraft, type MovePoint, type Viewport } from "@ui-sdk/core";

// The canvas's behavior: an endless surface that pans and zooms
// (createViewport), with designs on it that people drag by their title bar
// (createMove, scaled by the zoom so a design stays under the pointer). The
// positions are the canvas's, held by the page's Yjs copy: the board only
// asks for new ones. It reports where the pointer is, in canvas units, for
// the person's cursor.

type Point = { readonly x: number; readonly y: number };

type BoardOptions = {
  positions: Record<string, MovePoint>;
  onPositionsChange?: (positions: Record<string, MovePoint>) => void;
  onViewportChange?: (viewport: Viewport) => void;
  onPointer?: (point: Point | null) => void;
};

const ITEM = "[data-slot=canvas-board-element]";

export const board = definePrimitive({
  name: "canvas-board",
  options: { positions: "value", onPositionsChange: "callback", onViewportChange: "callback", onPointer: "callback" },
  controlled: ["positions"],
  state: (options: BoardOptions) => ({
    positions: options.positions,
    moving: null as MoveDraft | null,
    viewport: { x: 120, y: 120, zoom: 1 } as Viewport,
  }),
  sync: (options) => ({ positions: options.positions }),
  live: ["viewport", "moving"],
  api: (context) => {
    const change = createChange(context);
    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("root"),
      minZoom: () => 0.1,
      maxZoom: () => 3,
      set: (value, details) => change("viewport", value, details),
    });
    const move = createMove(context, {
      key: "positions",
      draft: "moving",
      scale: () => viewport.get().zoom,
      set: (value, details) => change("positions", value, details),
    });
    const fitAll = () => {
      const frame = context.element("root");
      const rects = [...(frame?.querySelectorAll<HTMLElement>(ITEM) ?? [])].map((item) => viewport.rectOf(item));
      if (rects.length === 0) return viewport.setViewport({ x: 120, y: 120, zoom: 1 });
      viewport.fit(
        {
          left: Math.min(...rects.map((rect) => rect.left)),
          top: Math.min(...rects.map((rect) => rect.top)),
          right: Math.max(...rects.map((rect) => rect.right)),
          bottom: Math.max(...rects.map((rect) => rect.bottom)),
        },
        { padding: { top: 72, right: 32, bottom: 32, left: 32 } },
      );
    };
    const pointer = (event: PointerEvent | null) => context.options().onPointer?.(event ? viewport.toCanvas(event.clientX, event.clientY) : null);
    return { viewport, move, fitAll, pointer };
  },
  slots: (slot) => ({
    root: slot({
      attrs: () => ({ tabindex: "0", role: "application", style: css({ position: "relative", overflow: "clip", "touch-action": "none" }) }),
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        pointerdown: (event, { el: element, api }) => {
          if (event.target === element) api.viewport.pointerdown(event);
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
    element: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, { key }) => ({
        role: "group",
        style: css({ position: "absolute", left: `${state.positions[key]?.x ?? 0}px`, top: `${state.positions[key]?.y ?? 0}px`, "pointer-events": "auto" }),
      }),
      live: live((state, { api, key }) => ({
        "data-dragging": api.move.dragging(state, key) ? "" : undefined,
        style: api.move.style(state, key),
      })),
    }),
    handle: slot<{ value: string }>({
      props: { value: "string" },
      attrs: () => ({ tabindex: "0", style: css({ "touch-action": "none", cursor: "grab" }) }),
      on: {
        keydown: (event, { api, key }) => api.move.keydown(event, key),
        pointerdown: (event, { el: element, api, key }) => {
          const item = element?.closest<HTMLElement>(ITEM);
          if (item) api.move.pointerdown(event, key, item);
        },
      },
    }),
    fit: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.fitAll() }),
    zoomIn: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(1.25) }),
    zoomOut: slot({ attrs: () => ({ type: "button" }), press: ({ api }) => api.viewport.zoomBy(0.8) }),
  }),
});
