import { showTab } from "~/testsNow";

// Where a step leads: the Code tab at a file, the Timeline at a decision.

/** How long the cards above a file are drawn and take their own height,
 *  moving it, after the page goes there. */
const SETTLING = 1000;

/** Hold the page at what `find` gives — `center`, else its start — while
 *  what is above it is drawn and takes its height, until the reader moves
 *  the page themselves. `before` readies it (a fold opened). */
const holdAt = (find: () => HTMLElement | null, block: ScrollLogicalPosition, before?: (element: HTMLElement) => void) => {
  const until = Date.now() + SETTLING;
  let moved = false;
  let readied = false;
  const stop = () => (moved = true);
  const events = ["wheel", "keydown", "pointerdown", "touchstart"] as const;
  for (const event of events) addEventListener(event, stop, { once: true, passive: true });
  const hold = () => {
    const element = find();
    if (element && !readied) {
      before?.(element);
      readied = true;
    }
    if (element && !moved) element.scrollIntoView({ block, behavior: "instant" });
    if (!moved && Date.now() < until) requestAnimationFrame(hold);
    else for (const event of events) removeEventListener(event, stop);
  };
  requestAnimationFrame(hold);
};

/** The Code tab, at a file's changes: a group of uses folded open to it,
 *  and held there while the cards above it are drawn. */
export const readCode = (file: string) => {
  showTab("code");
  holdAt(() => document.querySelector<HTMLElement>(`.hunk-group[data-file="${CSS.escape(file)}"]`), "start", (card) => {
    const folded = card.closest("details");
    if (folded && !folded.open) folded.open = true;
  });
};

/** The Timeline, at a decision or fork, held there while it settles. */
export const readDecision = (id: string) => {
  showTab("timeline");
  holdAt(() => document.getElementById(`point-${id}`), "center");
};
