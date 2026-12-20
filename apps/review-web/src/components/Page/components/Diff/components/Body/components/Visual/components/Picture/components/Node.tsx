import { For, Show } from "solid-js";
import type { VisualNode } from "~/data";
import { Thing } from "../../Thing";

type Box = { readonly x: number; readonly y: number };

/** One node, in its slot's shape: an element a box, an action a pill, a
 *  result a rounded box. One with an example shows it beneath, marked as a
 *  sample: the thing as it looks, the action's button on the row it acts
 *  on (where its link starts), a result's new row marked new. */
export function Node(props: { node: VisualNode; box?: Box }) {
  return (
    <div
      class={[
        "visual-node",
        props.node.kind,
        {
          placed: props.box !== undefined,
          scene: props.node.example !== undefined,
        },
      ]}
      data-node={props.node.id}
      style={props.box ? { transform: `translate(${props.box.x}px, ${props.box.y}px)` } : {}}
    >
      <Thing is={props.node.is} label={props.node.label} />
      <Show when={props.node.example}>
        {(example) => (
          <div class="visual-example">
            <span class="visual-example-mark">e.g.</span>
            <Show when={example().title}>
              {(title) => <p class="visual-example-title">{title()}</p>}
            </Show>
            <For each={example().rows}>
              {(row) => (
                <p
                  class={[
                    "visual-example-row",
                    {
                      new: row.here === true && props.node.button === undefined,
                    },
                  ]}
                >
                  <span>{row.text}</span>
                  <Show when={row.tag}>
                    {(tag) => <span class="visual-example-tag">{tag()}</span>}
                  </Show>
                  <Show when={row.here === true ? props.node.button : undefined}>
                    {(button) => (
                      <span class="visual-example-button" data-button>
                        {button().label ?? button().is}
                      </span>
                    )}
                  </Show>
                </p>
              )}
            </For>
          </div>
        )}
      </Show>
    </div>
  );
}
