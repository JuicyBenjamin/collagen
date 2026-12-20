import type { ElkNode } from "elkjs/lib/elk-api";
import type { Graph, PictureLine } from "./picture";

// Where the Diagram's boxes stand and how its lines run: ELK's layered
// algorithm, loaded only when a picture is placed. Apart from picture.ts so
// collagen, which reads only which lines are drawn (graphOf), never carries it.

/** Where the joined boxes stand and how the lines run, in pixels from the top left. */
export interface Placement {
  readonly width: number;
  readonly height: number;
  readonly boxes: ReadonlyMap<string, { readonly x: number; readonly y: number; readonly layer: number }>;
  /** each line's corners, from the box used to the box using it */
  readonly lines: ReadonlyArray<{ readonly line: PictureLine; readonly points: ReadonlyArray<readonly [number, number]> }>;
  /** how many layers the boxes stand in */
  readonly layers: number;
}

/** A layered drawing of a graph (Sugiyama, by ELK's layered algorithm): the
 *  boxes in layers left to right, each right of what it uses; ordered in
 *  their layer so as few lines cross as can be; placed so a line runs
 *  straight where its two boxes can stand level; lines at right angles, the
 *  lines into one box joined. `size` is each box's size, `gap` the space
 *  between boxes. ELK is loaded the first time a picture is placed. */
export const placeOf = async (graph: Graph, size: (id: string) => { readonly width: number; readonly height: number }, gap: number): Promise<Placement> => {
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const input: ElkNode = {
    id: "picture",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.mergeEdges": "true",
      "elk.layered.thoroughness": "100",
      "elk.layered.crossingMinimization.greedySwitch.type": "TWO_SIDED",
      // straight lines as network simplex finds them, but the boxes drawn from the top, not centred in a tall layer's height
      "elk.layered.nodePlacement.strategy": "BRANDES_KOEPF",
      "elk.layered.nodePlacement.bk.fixedAlignment": "RIGHTDOWN",
      "elk.spacing.nodeNode": String(gap),
      "elk.layered.spacing.nodeNodeBetweenLayers": String(gap * 1.5),
      "elk.spacing.edgeEdge": String(gap / 2),
      "elk.layered.spacing.edgeEdgeBetweenLayers": String(gap / 2),
      "elk.spacing.edgeNode": String(gap / 2),
      "elk.layered.spacing.edgeNodeBetweenLayers": String(gap / 2),
      "elk.padding": "[top=0,left=0,bottom=0,right=0]",
    },
    children: graph.joined.map((id) => ({ id, ...size(id) })),
    edges: graph.lines.map((line, index) => ({ id: String(index), sources: [line.to], targets: [line.from] })),
  };
  const laid = await new ELK().layout(input);
  const lefts = [...new Set((laid.children ?? []).map((child) => Math.round(child.x ?? 0)))].sort((one, other) => one - other);
  return {
    width: laid.width ?? 0,
    height: laid.height ?? 0,
    layers: lefts.length,
    boxes: new Map((laid.children ?? []).map((child) => [child.id, { x: child.x ?? 0, y: child.y ?? 0, layer: lefts.indexOf(Math.round(child.x ?? 0)) }])),
    lines: (laid.edges ?? []).map((edge) => ({
      line: graph.lines[Number(edge.id)]!,
      points: (edge.sections ?? []).flatMap((section) => [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map((point) => [point.x, point.y] as const)),
    })),
  };
};
