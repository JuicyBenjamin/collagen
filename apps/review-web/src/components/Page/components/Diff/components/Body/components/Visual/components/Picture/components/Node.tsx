import type { VisualNode } from "~/data";

type Box = { readonly x: number; readonly y: number };

/** One node, in its slot's shape: what you see a box, what you do a pill,
 *  what you get a rounded box. */
export function Node(props: { node: VisualNode; box?: Box }) {
  return (
    <div class={["visual-node", props.node.kind, { placed: props.box !== undefined }]} data-node={props.node.id} style={props.box ? { transform: `translate(${props.box.x}px, ${props.box.y}px)` } : {}}>
      {props.node.label}
    </div>
  );
}
