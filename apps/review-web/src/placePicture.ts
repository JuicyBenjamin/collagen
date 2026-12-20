import type { ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";

// Where a Visual's picture puts each node, how its links run and where
// their words sit: ELK's layered algorithm, loaded only when a picture is
// drawn, apart so the cli that imports the page's data never carries it.

type Size = { readonly width: number; readonly height: number };
type Point = readonly [number, number];
type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** A picture placed, in pixels from its top left. */
export interface PicturePlacement {
  readonly width: number;
  readonly height: number;
  /** each node, an element that holds others sized around them */
  readonly nodes: ReadonlyMap<string, Box>;
  /** each link by its index: its corners, and where its words sit */
  readonly links: ReadonlyArray<{ readonly points: ReadonlyArray<Point>; readonly label?: { readonly x: number; readonly y: number } }>;
}

/** A layered drawing of a picture, left to right (top down with `down`,
 *  for a narrow room). `nodes` in the order given, each with its size and
 *  the element it is `in`: an element that holds others is drawn around
 *  them, `head` above them for its own words. `label` is each link's words
 *  and their size (none: no words). `way` is the way through, start to
 *  end: its nodes come first in every layer and its links are kept
 *  straightest, so it reads as one line and everything else branches off. */
export const placePicture = async (
  nodes: ReadonlyArray<{ readonly id: string; readonly in?: string } & Size>,
  links: ReadonlyArray<{ readonly from: string; readonly to: string }>,
  label: (index: number) => (Size & { readonly text: string }) | undefined,
  head: (id: string) => number,
  gap: number,
  way: ReadonlyArray<string>,
  down = false,
): Promise<PicturePlacement> => {
  const onWay = (from: string, to: string) => way.some((id, at) => id === from && way[at + 1] === to);
  const ordered = [...way.flatMap((id) => nodes.filter((node) => node.id === id)), ...nodes.filter((node) => !way.includes(node.id))];
  const holds = (id: string) => ordered.some((node) => node.in === id);
  // how far each node is from the start: a link to one no farther on goes back
  const rank = new Map<string, number>(way[0] === undefined ? [] : [[way[0], 0]]);
  for (let queue = [...rank.keys()], at = queue.shift(); at !== undefined; at = queue.shift())
    for (const link of links)
      if (link.from === at && !rank.has(link.to)) {
        rank.set(link.to, rank.get(at)! + 1);
        queue.push(link.to);
      }
  const back = (from: string, to: string) => (rank.get(to) ?? Infinity) <= (rank.get(from) ?? -Infinity);
  // a link comes in on the near side and leaves on the far side, each at one
  // point, so the way through stays straight; one going back comes in on a
  // side of its own and never runs over the line it returns along
  const sides = down ? { in: "NORTH", out: "SOUTH", back: "EAST" } : { in: "WEST", out: "EAST", back: "SOUTH" };
  const port = (id: string, end: keyof typeof sides) => (holds(id) ? id : `${id}:${end}`);
  const build = (node: (typeof nodes)[number]): ElkNode =>
    holds(node.id)
      ? {
          id: node.id,
          layoutOptions: { "elk.padding": `[top=${head(node.id) + gap / 2},left=${gap / 2},bottom=${gap / 2},right=${gap / 2}]`, "elk.nodeSize.constraints": "MINIMUM_SIZE", "elk.nodeSize.minimum": `(${node.width}, ${node.height})` },
          children: ordered.filter((child) => child.in === node.id).map(build),
        }
      : {
          id: node.id,
          width: node.width,
          height: node.height,
          ports: (Object.keys(sides) as Array<keyof typeof sides>).map((end) => ({ id: `${node.id}:${end}`, width: 0, height: 0, layoutOptions: { "elk.port.side": sides[end] } })),
          layoutOptions: {
            "elk.portConstraints": "FIXED_SIDE",
            ...(node.id === "start" ? { "elk.layered.layering.layerConstraint": "FIRST" } : node.id === "end" ? { "elk.layered.layering.layerConstraint": "LAST" } : {}),
          },
        };
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const input: ElkNode = {
    id: "picture",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": down ? "DOWN" : "RIGHT",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.json.edgeCoords": "ROOT",
      "elk.json.shapeCoords": "ROOT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.thoroughness": "100",
      // the way through first in every layer, and its links straightest
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      // links into one side of a node meet it at one point
      "elk.layered.mergeEdges": "true",
      // the start on the left, a retry turning back still reads as going back
      "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",
      "elk.edgeLabels.placement": "CENTER",
      "elk.layered.edgeLabels.sideSelection": "SMART_UP",
      "elk.spacing.nodeNode": String(gap),
      // a link's words stand in a layer of their own, so this gap counts twice
      "elk.layered.spacing.nodeNodeBetweenLayers": String(gap),
      "elk.layered.spacing.edgeNodeBetweenLayers": String(gap / 2),
      "elk.spacing.edgeEdge": String(gap / 2),
      "elk.spacing.edgeNode": String(gap / 2),
      "elk.spacing.edgeLabel": String(gap / 4),
      "elk.padding": "[top=0,left=0,bottom=0,right=0]",
    },
    children: ordered.filter((node) => node.in === undefined).map(build),
    edges: links.map((link, index): ElkExtendedEdge => {
      const words = label(index);
      return {
        id: String(index),
        sources: [port(link.from, "out")],
        targets: [port(link.to, back(link.from, link.to) ? "back" : "in")],
        ...(onWay(link.from, link.to) ? { layoutOptions: { "elk.layered.priority.straightness": "10", "elk.layered.priority.direction": "10" } } : {}),
        ...(words ? { labels: [{ id: `l${index}`, ...words }] } : {}),
      };
    }),
  };
  const laid = await new ELK().layout(input);
  const boxes = new Map<string, Box>();
  const walk = (node: ElkNode) => {
    for (const child of node.children ?? []) {
      boxes.set(child.id, { x: child.x ?? 0, y: child.y ?? 0, width: child.width ?? 0, height: child.height ?? 0 });
      walk(child);
    }
  };
  walk(laid);
  const edges = new Map<string, ElkExtendedEdge>();
  const gather = (node: ElkNode) => {
    for (const edge of node.edges ?? []) edges.set(edge.id, edge);
    for (const child of node.children ?? []) gather(child);
  };
  gather(laid);
  return {
    width: laid.width ?? 0,
    height: laid.height ?? 0,
    nodes: boxes,
    links: links.map((_, index) => {
      const edge = edges.get(String(index));
      const words = edge?.labels?.[0];
      return {
        points: (edge?.sections ?? []).flatMap((section) => [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map((point) => [point.x, point.y] as const)),
        ...(words ? { label: { x: words.x ?? 0, y: words.y ?? 0 } } : {}),
      };
    }),
  };
};
