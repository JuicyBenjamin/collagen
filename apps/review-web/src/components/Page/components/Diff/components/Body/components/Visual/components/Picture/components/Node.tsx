import type { VisualNode } from "~/data";
import { Thing } from "../../Thing";

type Box = { readonly x: number; readonly y: number };

/** One node, in its slot's shape: an element a box, an action a pill, a
 *  result a rounded box. */
export function Node(props: { node: VisualNode; box?: Box }) {
  return (
    <div class={["visual-node", props.node.kind, { placed: props.box !== undefined }]} data-node={props.node.id} style={props.box ? { transform: `translate(${props.box.x}px, ${props.box.y}px)` } : {}}>
      <Thing is={props.node.is} label={props.node.label} />
    </div>
  );
}
