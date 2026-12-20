import type { ElkNode } from "elkjs/lib/elk-api";

// Where a flow's states stand, how its moves run and where their words sit:
// ELK's layered algorithm, loaded only when a flow is drawn, apart so the cli
// that imports the page's data never carries it.

type Size = { readonly width: number; readonly height: number };
type Point = readonly [number, number];

/** A flow placed, in pixels from the top left. */
export interface FlowPlacement {
  readonly width: number;
  readonly height: number;
  readonly states: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  /** each move by its index: its corners, and where its words sit */
  readonly moves: ReadonlyArray<{ readonly points: ReadonlyArray<Point>; readonly label?: { readonly x: number; readonly y: number } }>;
}

/** A layered drawing of a flow, left to right from its first state (top
 *  down with `down`, for a narrow room): states
 *  ordered so as few moves cross as can be, moves at right angles with their
 *  words beside them. `size` is each state's size, `label` each move's
 *  words and their size (none: no words; ELK places only words it is given),
 *  `gap` the space between states. `way` is the way through, start to
 *  success: its states come first in every layer and its moves are kept
 *  straightest, so it reads as one line and the failures branch off it. */
export const placeFlow = async (
  states: ReadonlyArray<string>,
  moves: ReadonlyArray<{ readonly from: string; readonly to: string }>,
  size: (id: string) => Size,
  label: (index: number) => (Size & { readonly text: string }) | undefined,
  gap: number,
  way: ReadonlyArray<string>,
  down = false,
): Promise<FlowPlacement> => {
  const onWay = (from: string, to: string) => way.some((id, at) => id === from && way[at + 1] === to);
  const ordered = [...way, ...states.filter((id) => !way.includes(id))];
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const input: ElkNode = {
    id: "flow",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": down ? "DOWN" : "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.thoroughness": "100",
      // the way through first in every layer, and its moves straightest
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      // the start on the left, failures turning back still read as going back
      "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",
      "elk.edgeLabels.placement": "CENTER",
      "elk.layered.edgeLabels.sideSelection": "SMART_UP",
      "elk.spacing.nodeNode": String(gap),
      // a move's words stand in a layer of their own, so this gap counts twice
      "elk.layered.spacing.nodeNodeBetweenLayers": String(gap),
      "elk.layered.spacing.edgeNodeBetweenLayers": String(gap / 2),
      "elk.spacing.edgeEdge": String(gap / 2),
      "elk.spacing.edgeNode": String(gap / 2),
      "elk.spacing.edgeLabel": String(gap / 4),
      "elk.padding": "[top=0,left=0,bottom=0,right=0]",
    },
    children: ordered.map((id) => ({ id, ...size(id), ...(id === states[0] ? { layoutOptions: { "elk.layered.layering.layerConstraint": "FIRST" } } : {}) })),
    edges: moves.map((move, index) => {
      const words = label(index);
      return {
        id: String(index),
        sources: [move.from],
        targets: [move.to],
        ...(onWay(move.from, move.to) ? { layoutOptions: { "elk.layered.priority.straightness": "10", "elk.layered.priority.direction": "10" } } : {}),
        ...(words ? { labels: [{ id: `l${index}`, ...words }] } : {}),
      };
    }),
  };
  const laid = await new ELK().layout(input);
  const byId = new Map((laid.edges ?? []).map((edge) => [edge.id, edge]));
  return {
    width: laid.width ?? 0,
    height: laid.height ?? 0,
    states: new Map((laid.children ?? []).map((child) => [child.id, { x: child.x ?? 0, y: child.y ?? 0 }])),
    moves: moves.map((_, index) => {
      const edge = byId.get(String(index));
      const words = edge?.labels?.[0];
      return {
        points: (edge?.sections ?? []).flatMap((section) => [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map((point) => [point.x, point.y] as const)),
        ...(words ? { label: { x: words.x ?? 0, y: words.y ?? 0 } } : {}),
      };
    }),
  };
};
