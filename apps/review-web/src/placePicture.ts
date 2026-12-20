import type { ElkExtendedEdge, ElkNode } from "elkjs/lib/elk-api";

// Where a Visual's picture puts each node, how its links run and where
// their words sit: ELK's layered algorithm, loaded only when a picture is
// drawn, apart so the cli that imports the page's data never carries it.

type Size = { readonly width: number; readonly height: number };
type Point = readonly [number, number];
type Box = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/** A picture placed, in pixels from its top left. */
export interface PicturePlacement {
  readonly width: number;
  readonly height: number;
  /** each node */
  readonly nodes: ReadonlyMap<string, Box>;
  /** each link by its index: its corners, and where its words sit */
  readonly links: ReadonlyArray<{
    readonly points: ReadonlyArray<Point>;
    readonly label?: { readonly x: number; readonly y: number };
  }>;
}

/** A layered drawing of a picture, left to right (top down with `down`,
 *  for a narrow room). `nodes` in the order given, each with its size.
 *  `label` is each link's words
 *  and their size (none: no words). `way` is the way through, start to
 *  end: its nodes come first in every layer and its links are kept
 *  straightest, so it reads as one line and everything else branches off.
 *  A node's `out`, across only: how far down its links leave and come in
 *  (a button's row in a scene) instead of its middle. */
export const placePicture = async (
  nodes: ReadonlyArray<{ readonly id: string; readonly out?: number } & Size>,
  links: ReadonlyArray<{ readonly from: string; readonly to: string }>,
  label: (index: number) => (Size & { readonly text: string }) | undefined,
  gap: number,
  way: ReadonlyArray<string>,
  down = false,
): Promise<PicturePlacement> => {
  const onWay = (from: string, to: string) =>
    way.some((id, at) => id === from && way[at + 1] === to);
  const ordered = [
    ...way.flatMap((id) => nodes.filter((node) => node.id === id)),
    ...nodes.filter((node) => !way.includes(node.id)),
  ];
  // how far each node is from the start: a link to one no farther on goes back
  const rank = new Map<string, number>(way[0] === undefined ? [] : [[way[0], 0]]);
  for (let queue = [...rank.keys()], at = queue.shift(); at !== undefined; at = queue.shift())
    for (const link of links)
      if (link.from === at && !rank.has(link.to)) {
        rank.set(link.to, rank.get(at)! + 1);
        queue.push(link.to);
      }
  const back = (from: string, to: string) =>
    (rank.get(to) ?? Infinity) <= (rank.get(from) ?? -Infinity);
  // a link comes in on the near side and leaves on the far side, each at one
  // point, so the way through stays straight; one going back comes in on a
  // side of its own and never runs over the line it returns along
  const sides = down
    ? { in: "NORTH", out: "SOUTH", back: "EAST" }
    : { in: "WEST", out: "EAST", back: "SOUTH" };
  const port = (id: string, end: keyof typeof sides) => `${id}:${end}`;
  const build = (node: (typeof nodes)[number]): ElkNode => {
    const fixed = !down && node.out !== undefined;
    const spot = {
      in: [0, node.out],
      out: [node.width, node.out],
      back: [node.width / 2, node.height],
    } as const;
    return {
      id: node.id,
      width: node.width,
      height: node.height,
      ports: (Object.keys(sides) as Array<keyof typeof sides>).map((end) => ({
        id: `${node.id}:${end}`,
        width: 0,
        height: 0,
        ...(fixed ? { x: spot[end][0], y: spot[end][1] } : {}),
        layoutOptions: { "elk.port.side": sides[end] },
      })),
      layoutOptions: {
        "elk.portConstraints": fixed ? "FIXED_POS" : "FIXED_SIDE",
        ...(node.id === "start"
          ? { "elk.layered.layering.layerConstraint": "FIRST" }
          : node.id === "end"
            ? { "elk.layered.layering.layerConstraint": "LAST" }
            : {}),
      },
    };
  };
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const input: ElkNode = {
    id: "picture",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": down ? "DOWN" : "RIGHT",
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
    children: ordered.map(build),
    edges: links.map((link, index): ElkExtendedEdge => {
      const words = label(index);
      return {
        id: String(index),
        sources: [port(link.from, "out")],
        targets: [port(link.to, back(link.from, link.to) ? "back" : "in")],
        ...(onWay(link.from, link.to)
          ? {
              layoutOptions: {
                "elk.layered.priority.straightness": "10",
                "elk.layered.priority.direction": "10",
              },
            }
          : {}),
        ...(words ? { labels: [{ id: `l${index}`, ...words }] } : {}),
      };
    }),
  };
  const laid = await new ELK().layout(input);
  const boxes = new Map<string, Box>();
  const walk = (node: ElkNode) => {
    for (const child of node.children ?? []) {
      boxes.set(child.id, {
        x: child.x ?? 0,
        y: child.y ?? 0,
        width: child.width ?? 0,
        height: child.height ?? 0,
      });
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
        points: (edge?.sections ?? []).flatMap((section) =>
          [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(
            (point) => [point.x, point.y] as const,
          ),
        ),
        ...(words ? { label: { x: words.x ?? 0, y: words.y ?? 0 } } : {}),
      };
    }),
  };
};

/** A picture placed across, wrapped to `room` like text: cut between its
 *  columns into rows, each row still left to right from the left edge, a
 *  link from one row to the next running down below the row and in at the
 *  top of the step it goes to. Null when one column alone is wider than
 *  the room: then no row can hold it. */
export const wrapPicture = (
  placed: PicturePlacement,
  links: ReadonlyArray<{ readonly from: string; readonly to: string }>,
  label: (index: number) => Size | undefined,
  room: number,
  gap: number,
): PicturePlacement | null => {
  if (placed.width <= room) return placed;
  // columns: nodes whose spans across overlap stand in one column
  const spans = [...placed.nodes.entries()]
    .map(([id, box]) => ({ id, from: box.x, to: box.x + box.width }))
    .sort((a, b) => a.from - b.from);
  const columns: Array<{ from: number; to: number; ids: Array<string> }> = [];
  for (const span of spans) {
    const last = columns.at(-1);
    if (last && span.from < last.to) {
      last.to = Math.max(last.to, span.to);
      last.ids.push(span.id);
    } else columns.push({ from: span.from, to: span.to, ids: [span.id] });
  }
  // a link leaving a row turns down beside its step: half a gap of room for it
  const turn = gap / 2;
  if (columns.some((column) => column.to - column.from + turn > room)) return null;
  const rows: Array<{ from: number; columns: Array<(typeof columns)[number]> }> = [];
  for (const column of columns) {
    const row = rows.at(-1);
    if (row && column.to - row.from + turn <= room) row.columns.push(column);
    else rows.push({ from: column.from, columns: [column] });
  }
  if (rows.length === 1) return placed;
  const rowOf = new Map<string, number>();
  rows.forEach((row, at) =>
    row.columns.forEach((column) => column.ids.forEach((id) => rowOf.set(id, at))),
  );
  // each row's height, as placed across: its nodes, and its own links and words
  const tops = rows.map(() => Infinity);
  const bottoms = rows.map(() => -Infinity);
  const reach = (row: number, top: number, bottom: number) => {
    tops[row] = Math.min(tops[row]!, top);
    bottoms[row] = Math.max(bottoms[row]!, bottom);
  };
  for (const [id, box] of placed.nodes) reach(rowOf.get(id)!, box.y, box.y + box.height);
  links.forEach((link, index) => {
    const row = rowOf.get(link.from);
    if (row === undefined || row !== rowOf.get(link.to)) return;
    for (const [, down] of placed.links[index]?.points ?? []) reach(row, down, down);
    const words = placed.links[index]?.label;
    const size = label(index);
    if (words && size) reach(row, words.y, words.y + size.height);
  });
  // rows one under the other, a channel between each for the link that turns
  const channel = gap * 2;
  const offsets: Array<number> = [];
  let down = 0;
  rows.forEach((row, at) => {
    offsets.push(down - tops[at]!);
    down += bottoms[at]! - tops[at]! + channel;
  });
  const move = (row: number, [across, at]: readonly [number, number]) =>
    [across - rows[row]!.from, at + offsets[row]!] as const;
  const nodes = new Map<string, Box>();
  for (const [id, box] of placed.nodes) {
    const row = rowOf.get(id)!;
    const [across, down] = move(row, [box.x, box.y]);
    nodes.set(id, { ...box, x: across, y: down });
  }
  const placedLinks = links.map((link, index) => {
    const was = placed.links[index]!;
    const from = rowOf.get(link.from)!;
    const to = rowOf.get(link.to)!;
    if (from === to) {
      const points = was.points.map((point) => move(from, point));
      const words = was.label ? move(from, [was.label.x, was.label.y]) : undefined;
      return { points, ...(words ? { label: { x: words[0], y: words[1] } } : {}) };
    }
    // out of its step's far side, down into the channel under its row, back
    // to the step it goes to and in at its top
    const source = nodes.get(link.from)!;
    const target = nodes.get(link.to)!;
    const start = was.points[0]
      ? move(from, was.points[0])
      : ([source.x + source.width, source.y + source.height / 2] as const);
    const side = source.x + source.width + turn;
    const under = offsets[from]! + bottoms[from]! + channel / 2;
    const into = target.x + target.width / 2;
    const points: ReadonlyArray<Point> = [
      start,
      [side, start[1]],
      [side, under],
      [into, under],
      [into, target.y],
    ];
    const size = label(index);
    return {
      points,
      ...(was.label && size
        ? { label: { x: (side + into) / 2 - size.width / 2, y: under - size.height - gap / 8 } }
        : {}),
    };
  });
  const width = Math.max(
    ...rows.map((row) => Math.max(...row.columns.map((column) => column.to)) - row.from + turn),
  );
  return { width, height: down - channel, nodes, links: placedLinks };
};
