import { For, Show } from "solid-js";
import type { VisualNode } from "~/data";
import { Thing } from "../../Thing";

type Box = { readonly x: number; readonly y: number };

/** One node, in its kind's shape: an element a box, an action a pill, a
 *  result a rounded box. One with an example shows it beneath, marked as a
 *  sample: the thing as it looks, the action's button on the item it acts
 *  on (where its link starts), a result's new item marked new. */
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
      <Thing description={props.node.description} label={props.node.label} />
      <Show when={props.node.example}>
        {(example) => (
          <div class="visual-example">
            <span class="visual-example-mark">e.g.</span>
            <Show when={example().title}>
              {(title) => <p class="visual-example-title">{title()}</p>}
            </Show>
            <For each={example().items}>
              {(item) => (
                <p
                  class={[
                    "visual-example-item",
                    {
                      new: item.highlighted === true && props.node.button === undefined,
                    },
                  ]}
                >
                  <span>{item.text}</span>
                  <Show when={item.badge}>
                    {(badge) => <span class="visual-example-badge">{badge()}</span>}
                  </Show>
                  <Show when={item.highlighted === true ? props.node.button : undefined}>
                    {(button) => (
                      <span class="visual-example-button" data-button>
                        {button().label ?? button().description}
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
