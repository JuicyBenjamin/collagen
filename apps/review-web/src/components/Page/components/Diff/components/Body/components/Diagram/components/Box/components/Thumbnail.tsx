import { createSignal, onCleanup, Show } from "solid-js";
import type { SpotDrawn } from "~/data";
import { Appear } from "~/components/Appear";
import { nearNow } from "~/nearNow";
import { cutOf } from "../../../../../../Design/components/Drawing";
import { Cropped } from "../../../../../../Design/components/Drawing/components/Cropped";

/** How tall a thumbnail stands, in steps of --spacing: its box is this tall
 *  from the first paint, so nothing moves when the drawing comes in. */
const TALL = 40;
/** The smallest a thumbnail draws its frame: its words stay readable, its top left cut to the box. */
const LEAST = 0.4;

/** A spot drawn small, at the top of its box: drawn once it comes near the
 *  window, never before — a review's picture may hold many — and in a box
 *  that stands at its size before and after. A click picks its box. */
export function Thumbnail(props: { drawn: SpotDrawn; onPick: () => void }) {
  const [near, setNear] = createSignal(false);
  const watch = (box: HTMLElement) => {
    const stop = nearNow.watch(box, (isNear) => {
      if (isNear) setNear(true);
    });
    onCleanup(stop);
  };
  return (
    <figure class="picture-thumb" ref={watch} onClick={() => props.onPick()} aria-hidden="true">
      <Show when={cutOf(props.drawn)} fallback={<p class="stale">Gone from the canvas</p>}>
        {(cut) => <Appear when={near()}>{() => <Cropped frame={cut().frame} parts={cut().parts} focus={cut().focus} tall={TALL} least={LEAST} />}</Appear>}
      </Show>
    </figure>
  );
}
