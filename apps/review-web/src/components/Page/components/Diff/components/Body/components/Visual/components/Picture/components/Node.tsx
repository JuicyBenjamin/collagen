import { Show } from "solid-js";
import type { VisualNode } from "~/data";

type Box = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };

/** One node, in its kind's shape: an element a box (holding what is in it,
 *  its words on top), an action a pill, a state a rounded box, a function a
 *  box with double sides, a branch a diamond. Its edge is coloured only when
 *  the change made it new, changed or removed. A function with a contract
 *  opens it. */
export function Node(props: { node: VisualNode; holds: boolean; box?: Box; open: boolean; onOpen: () => void }) {
  const classes = () => ["visual-node", props.node.kind, props.node.change, { holds: props.holds, placed: props.box !== undefined, open: props.open }];
  const style = () => (props.box ? { transform: `translate(${props.box.x}px, ${props.box.y}px)`, ...(props.holds ? { width: `${props.box.width}px`, height: `${props.box.height}px` } : {}) } : {});
  const words = () => (
    <>
      <Show when={props.node.kind === "branch"}>
        <svg class="visual-diamond" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon points="0,50 50,0 100,50 50,100" vector-effect="non-scaling-stroke" />
        </svg>
      </Show>
      <span class="visual-node-label" data-head={props.holds ? props.node.id : undefined}>
        {props.node.label}
      </span>
    </>
  );
  return props.node.contract ? (
    <button type="button" class={classes()} data-node={props.node.id} style={style()} aria-expanded={props.open ? "true" : "false"} onClick={() => props.onOpen()}>
      {words()}
    </button>
  ) : (
    <div class={classes()} data-node={props.node.id} style={style()}>
      {words()}
    </div>
  );
}
