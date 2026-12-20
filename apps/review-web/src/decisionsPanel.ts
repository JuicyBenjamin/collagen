import { animate } from "motion";
import { spacePx } from "~/lengths";

// The decisions beside a unit opens and folds in place: on a wide window it is a
// column on the right that grows from nothing — across, as the code eases
// narrower, and down, so folded it holds no height open beneath a short
// unit — its reasons sliding in from that side; on a narrow one it unfolds
// down under the unit's head. Animated with Motion — none at all when the reader
// asks their system for less motion.

/** How wide the decisions' column is open. */
export const DECISIONS_WIDTH = 280;
/** The space under it on a narrow window. */
const DECISIONS_BELOW = 3.5;

const EASE = [0.22, 1, 0.36, 1] as const;
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** How tall the panel can grow on a wide window: its rail is as tall as the
 *  window at most (styles.css), less the toggle above the panel — a longer
 *  column scrolls inside it, so opening grows only to that. */
const room = (panel: HTMLElement): number => {
  const rail = panel.parentElement;
  const most = rail ? parseFloat(getComputedStyle(rail).maxHeight) : NaN;
  if (!rail || Number.isNaN(most)) return Infinity;
  return Math.max(0, most - (panel.getBoundingClientRect().top - rail.getBoundingClientRect().top));
};

/** Bring the panel to `open` on the window's layout (`wide`): moved, unless `instant`. */
export async function placeDecisions(panel: HTMLElement, inner: HTMLElement, open: boolean, wide: boolean, instant: boolean): Promise<void> {
  const duration = instant || still.matches ? 0 : 0.32;
  panel.inert = !open;
  if (open) panel.style.visibility = "visible";
  // the other layout's measures go: a resize across the line starts clean
  if (wide) {
    panel.style.marginBottom = "";
  } else {
    panel.style.width = "";
  }
  // moving, its edges say nothing: shrinking, the reasons overflow it for a
  // moment, and a "more below" fade would glow at its foot as it closes
  panel.toggleAttribute("data-moving", duration > 0);
  const reasons = animate(inner, { opacity: open ? 1 : 0, x: open || !wide ? 0 : 16, y: open || wide ? 0 : -6 }, { duration: open ? duration : duration * 0.6, ease: EASE, delay: open ? duration * 0.25 : 0 });
  const box = wide
    ? animate(panel, { width: open ? DECISIONS_WIDTH : 0, height: open ? Math.min(inner.offsetHeight, room(panel)) : 0 }, { duration, ease: EASE })
    : animate(panel, { height: open ? inner.offsetHeight : 0, marginBottom: open ? spacePx(DECISIONS_BELOW) : 0 }, { duration, ease: EASE });
  await Promise.all([box, reasons]);
  panel.removeAttribute("data-moving");
  // open, it follows its content's height from here on
  if (open) panel.style.height = "auto";
  if (!open) panel.style.visibility = "hidden";
}

/** Marks which ends of a scrolling decisions column have more beyond them — `data-above`,
 *  `data-below` — so styles.css softens those edges as the top of the page
 *  does. Kept up on scroll and whenever the panel or its reasons change size;
 *  lets go once the panel leaves the page. */
export function keepEdges(panel: HTMLElement): void {
  const mark = () => {
    // the reasons' own height, not the panel's scroll height: the fades are
    // taller than a short column, and would count as more of it below
    const tall = (panel.firstElementChild as HTMLElement | null)?.offsetHeight ?? panel.scrollHeight;
    const below = tall - panel.clientHeight - panel.scrollTop;
    panel.toggleAttribute("data-above", panel.scrollTop > 1);
    panel.toggleAttribute("data-below", below > 1);
  };
  // it is made before it is placed: only a panel that was on the page and left it is done
  let placed = false;
  const sizes = new ResizeObserver(() => {
    if (panel.isConnected) placed = true;
    else if (placed) return sizes.disconnect();
    mark();
  });
  sizes.observe(panel);
  if (panel.firstElementChild) sizes.observe(panel.firstElementChild);
  panel.addEventListener("scroll", mark, { passive: true });
}

/** How long opening takes — what a jump to a reason inside waits for. */
export const decisionsOpening = (): number => (still.matches ? 0 : 340);
