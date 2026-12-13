import { createMemo, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import type { Present } from "../room";

// Everyone else's pointer on the canvas, in canvas units inside the zoomed
// world and kept at one size whatever the zoom. A person's follows their
// hand; an AI's glides to where it works next, under its person's name and
// colour, with what it is looking at outlined and what it is doing beside it.

export function Cursors(props: { readonly others: ReadonlyArray<Present>; readonly zoom: number }): JSX.Element {
  // one element per client, kept while it moves: a new one each time would never glide
  const byClient = createMemo(() => new Map(props.others.map((present) => [present.client, present])));
  const clients = createMemo(() => props.others.map((present) => present.client));
  return (
    <For each={clients()}>
      {(client) => {
        const present = () => byClient().get(client);
        const color = () => present()?.color ?? "currentColor";
        return (
          <>
            <Show when={present()?.looking}>
              <div
                class="canvas-looking"
                style={{
                  "--who": color(),
                  transform: `translate(${present()?.looking?.x ?? 0}px, ${present()?.looking?.y ?? 0}px)`,
                  width: `${present()?.looking?.width ?? 0}px`,
                  height: `${present()?.looking?.height ?? 0}px`,
                }}
              />
            </Show>
            <Show when={present()?.cursor}>
              <div
                class="canvas-cursor"
                data-agent={present()?.agent ? "" : undefined}
                style={{ "--who": color(), transform: `translate(${present()?.cursor?.x ?? 0}px, ${present()?.cursor?.y ?? 0}px)` }}
              >
                <div class="canvas-cursor-mark" style={{ transform: `scale(${1 / props.zoom})` }}>
                  <Show
                    when={present()?.agent}
                    fallback={
                      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                        <path d="M1 1 L14 7 L8 8.5 L6 15 Z" />
                      </svg>
                    }
                  >
                    <svg class="canvas-cursor-sparkle" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
                      <path d="M8 0 C8.6 5 11 7.4 16 8 C11 8.6 8.6 11 8 16 C7.4 11 5 8.6 0 8 C5 7.4 7.4 5 8 0 Z" />
                    </svg>
                  </Show>
                  <span class="canvas-cursor-name">{present()?.agent ? `${present()?.agent} · ${present()?.name}` : present()?.name}</span>
                  <Show when={present()?.agent && present()?.doing}>
                    <span class="canvas-cursor-doing">{present()?.doing}</span>
                  </Show>
                </div>
              </div>
            </Show>
          </>
        );
      }}
    </For>
  );
}
