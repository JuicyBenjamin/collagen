import { showTab } from "~/testsNow";

// Where the diagram's steps lead: the Code tab at a file, the Decisions tab
// at a decision. Shared by the box beside the diagram and the folded files.

/** How long the cards above a file are drawn and take their own height,
 *  moving it, after the page goes there. */
const SETTLING = 1000;

/** The Code tab, at a file's changes: a group of uses folded open to it,
 *  and held there while the cards above it are drawn — until the reader
 *  moves the page themselves. */
export const readCode = (file: string) => {
  showTab("code");
  requestAnimationFrame(() => {
    const card = document.querySelector<HTMLElement>(`.hunk-group[data-file="${CSS.escape(file)}"]`);
    if (!card) return;
    const folded = card.closest("details");
    if (folded && !folded.open) folded.open = true;
    const until = Date.now() + SETTLING;
    let moved = false;
    const stop = () => (moved = true);
    const events = ["wheel", "keydown", "pointerdown", "touchstart"] as const;
    for (const event of events) addEventListener(event, stop, { once: true, passive: true });
    const hold = () => {
      if (!moved) card.scrollIntoView({ block: "start", behavior: "instant" });
      if (!moved && Date.now() < until) requestAnimationFrame(hold);
      else for (const event of events) removeEventListener(event, stop);
    };
    hold();
  });
};

/** The Decisions tab, at a decision or fork in the road. */
export const readDecision = (id: string) => {
  showTab("decisions");
  requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`point-${id}`)?.scrollIntoView({ block: "center", behavior: "instant" })));
};
