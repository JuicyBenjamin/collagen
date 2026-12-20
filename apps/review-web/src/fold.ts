import { animate, cubicBezier } from "motion";
import { inTopLayer } from "./topLayer";
import { spacePx } from "~/lengths";

// A file folding to its header — marked viewed, or folded again by its
// chevron — closes over a quarter of a second instead of vanishing, so what
// comes after it slides up rather than jumping. Animated with Motion, as the
// decisions beside it are; none at all when the reader asks their system for less.

const EASE = [0.22, 1, 0.36, 1] as const;
/** How long a file's code takes to fold away: long enough to be seen
 *  closing, so marking it viewed reads as closing it, not as a jump. */
const FOLDS = 0.3;
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Close a file's card into its header: the card itself — its edge and
 *  corners — draws up to the header, the code inside fading as it is clipped,
 *  one box closing rather than a block shrinking under a header. What the
 *  reader cannot see (scrolled past above, still to come below) goes first,
 *  at once, the page shifted so nothing on screen moves: a long file closes
 *  where it can be seen, over the whole fold. Resolves with what puts the
 *  card back to its own size, for the caller to call once the folded file
 *  is drawn.
 *
 *  `carried` are comments that stay in sight folded (the ones waiting on the
 *  reader), in the order the folded file lists them under its header: the
 *  card closes onto them instead, and each goes from its line to its place
 *  in that list as the code folds — one motion, never gone with the code and
 *  back once it is folded. */
export async function foldAway(card: Element | null, carried: ReadonlyArray<HTMLElement> = []): Promise<() => void> {
  if (!(card instanceof HTMLElement) || still.matches) return () => undefined;
  // a change is display: contents (no box to shrink): its first one's body, and every part of the later ones
  const parts = [...card.querySelectorAll<HTMLElement>(":scope > .hunk.continued > *, :scope > .hunk:not(.continued) > .hunk-body")];
  const head = card.querySelector<HTMLElement>(".file");
  // seen from under the file's header (stuck or not) to the window's foot
  const seenFrom = Math.max(0, head?.getBoundingClientRect().bottom ?? 0);
  let cutAbove = 0;
  for (const element of parts) {
    const box = element.getBoundingClientRect();
    const above = Math.min(box.height, Math.max(0, seenFrom - box.top));
    const below = Math.min(box.height - above, Math.max(0, box.bottom - innerHeight));
    cutAbove += above;
    element.style.overflow = "hidden";
    element.style.height = `${box.height - above - below}px`;
    // what was above stays scrolled out of the shortened box
    element.scrollTop = above;
  }
  if (cutAbove > 0) scrollBy({ top: -cutAbove, behavior: "instant" });
  // the card closes, down to its header alone, or to its header and the comments it keeps
  const from = card.getBoundingClientRect().height;
  const border = Number.parseFloat(getComputedStyle(card).borderTopWidth) || 0;
  const headed = (head?.offsetHeight ?? 0) + border;
  const kept = carry(card, headed, carried);
  card.style.boxSizing = "border-box";
  card.style.height = `${from}px`;
  await Promise.all([
    ended(animate(card, { height: [from, kept ? headed + kept.height + border : (head?.offsetHeight ?? 0)] }, { duration: FOLDS, ease: EASE }), FOLDS),
    ...parts.map((element) => ended(animate(element, { opacity: [1, 0] }, { duration: FOLDS, ease: EASE }), FOLDS)),
    ...(kept?.moving ?? []),
  ]);
  return () => {
    for (const property of ["height", "box-sizing"]) card.style.removeProperty(property);
    // a part still drawn (the card did not fold after all) reads again as it was
    for (const element of parts) for (const property of ["height", "overflow", "opacity"]) element.style.removeProperty(property);
    kept?.land();
  };
}

/** Comments carried as their file folds: each drawn again over the card where
 *  it stands, the one in the code hidden, and moved to where the folded file
 *  lists it — under the header (`headed` from the card's top), after the
 *  ones before it, spaced as a thread spaces them. Gives the height they take
 *  there, their moves, and what takes the copies away once the folded file
 *  is drawn; null when there is nothing to carry. */
function carry(card: HTMLElement, headed: number, carried: ReadonlyArray<HTMLElement>): { readonly height: number; readonly moving: ReadonlyArray<Promise<unknown>>; readonly land: () => void } | null {
  const thread = carried[0]?.closest<HTMLElement>(".thread");
  if (!thread) return null;
  const spacing = getComputedStyle(thread);
  const gap = Number.parseFloat(spacing.rowGap) || 0;
  const top = Number.parseFloat(spacing.marginTop) || 0;
  const bottom = Number.parseFloat(spacing.marginBottom) || 0;
  const cardBox = card.getBoundingClientRect();
  const border = Number.parseFloat(getComputedStyle(card).borderLeftWidth) || 0;
  let at = headed - border + top;
  const copies = carried.map((comment) => {
    const box = comment.getBoundingClientRect();
    // in a thread of its own, so it reads as it did there; in the card, so
    // the card's styles reach it, and drawn over the page from where it stood
    const copy = document.createElement("div");
    copy.className = "thread";
    copy.setAttribute("aria-hidden", "true");
    Object.assign(copy.style, { inset: "auto", margin: "0", translate: `${box.left}px ${box.top}px`, width: `${box.width}px`, pointerEvents: "none" });
    copy.append(comment.cloneNode(true));
    card.append(copy);
    inTopLayer(copy);
    comment.style.visibility = "hidden";
    const to = at - (box.top - cardBox.top - border);
    at += box.height + gap;
    return { comment, copy, to };
  });
  return {
    height: top + (at - gap - (headed - border + top)) + bottom,
    moving: copies.map(({ copy, to }) => ended(animate(copy, { y: [0, to] }, { duration: FOLDS, ease: EASE }), FOLDS)),
    land: () => {
      for (const { comment, copy } of copies) {
        copy.remove();
        comment.style.removeProperty("visibility");
      }
    },
  };
}

/** How long a fold takes to settle: the file's code closing, then its unit's
 *  decisions folding when that was the unit's last file open. */
const SETTLING = 0.8;

/** Keep `element` — the header or button the reader just clicked — where it
 *  is on the window while the page folds around it, until it settles or the
 *  reader scrolls. A file folding under its stuck header takes the window's
 *  place with it otherwise: the page shrinks above it, the scroll stays, and
 *  the reader lands files further down. Put back on every frame the page
 *  changes height in, so it holds through the animation, not after it. */
export function holdInPlace(element: HTMLElement | undefined): Promise<void> {
  if (!element) return Promise.resolve();
  const top = element.getBoundingClientRect().top;
  const putBack = () => {
    const moved = element.getBoundingClientRect().top - top;
    // at once: the page's smooth scrolling is for the reader's jumps, not for holding a place
    if (element.isConnected && Math.abs(moved) > 0.5) window.scrollBy({ top: moved, behavior: "instant" });
  };
  const sizes = new ResizeObserver(putBack);
  sizes.observe(document.body);
  const reader = ["wheel", "touchmove", "keydown"] as const;
  return new Promise((settled) => {
    // the reader moving lets go where they are; settling puts it back once
    // more, for a tab out of sight that drew no frames to hold it on
    const letGo = (reading?: Event) => {
      if (!reading) putBack();
      sizes.disconnect();
      clearTimeout(timer);
      for (const kind of reader) removeEventListener(kind, letGo);
      settled();
    };
    const timer = setTimeout(() => letGo(), SETTLING * 1000);
    for (const kind of reader) addEventListener(kind, letGo, { passive: true });
  });
}

/** Bring a file's header to the window's top as its code folds up into it:
 *  from where it is, over the fold's own time and curve — one motion, so the
 *  reader sees the file close into its header and the next file come up
 *  under it, rather than being taken somewhere — and keep it there while
 *  the page settles (the unit's decisions folding with it), until the reader scrolls. */
export function glideToTop(section: Element | undefined): Promise<void> {
  if (!section) return Promise.resolve();
  const from = section.getBoundingClientRect().top;
  const curve = cubicBezier(...EASE);
  const start = performance.now();
  const reader = ["wheel", "touchmove", "keydown"] as const;
  return new Promise((settled) => {
    let frame = 0;
    const place = (now: number) => {
      const done = still.matches ? 1 : Math.min(1, (now - start) / (FOLDS * 1000));
      const off = section.getBoundingClientRect().top - (from + (restsAt() - from) * curve(done));
      // at once: the page's smooth scrolling is for the reader's jumps, not for this
      if (section.isConnected && Math.abs(off) > 0.5) window.scrollBy({ top: off, behavior: "instant" });
    };
    // put back as the page changes height, before it is painted — the
    // fold takes most of its height in the first frames, and a frame late
    // the header has already slipped out of the window — and on every frame
    // besides, for the glide's own way up
    const sizes = new ResizeObserver(() => place(performance.now()));
    sizes.observe(document.body);
    const letGo = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      sizes.disconnect();
      for (const kind of reader) removeEventListener(kind, letGo);
      settled();
    };
    const step = (now: number) => {
      place(now);
      frame = now - start < SETTLING * 1000 ? requestAnimationFrame(step) : (letGo(), 0);
    };
    // a tab out of sight draws no frames: it lands at the end all the same
    const timer = setTimeout(() => (place(start + SETTLING * 1000), letGo()), SETTLING * 1000 + 100);
    frame = requestAnimationFrame(step);
    for (const kind of reader) addEventListener(kind, letGo, { passive: true });
  });
}

/** An animation's end — or, where no frames come to run it (a tab out of
 *  sight, a main thread busy drawing a long file), soon after it should have
 *  ended, so nothing is left half open. Then it is cancelled: a finish that
 *  comes after the cleanup would write its last frame back onto the element
 *  (motion commits it), freezing a thread at the height it was measured at. */
const ended = (run: ReturnType<typeof animate>, seconds: number): Promise<unknown> =>
  Promise.race([run.finished, new Promise((done) => setTimeout(done, seconds * 1000 + 100))]).then(() => run.cancel());

/** Something opening, as it comes in: from nothing to its own height, fading
 *  in. Call it on the element as it is placed (a ref); it starts closed. */
export function enter(element: HTMLElement): void {
  if (still.matches) return;
  element.style.overflow = "hidden";
  element.style.height = "0px";
  element.style.opacity = "0";
  // placed by the time the code that made it is done; measured then
  queueMicrotask(() => {
    void ended(animate(element, { height: [0, element.scrollHeight], opacity: [0, 1] }, { duration: 0.22, ease: EASE }), 0.22).then(() => {
      for (const property of ["height", "opacity", "overflow"]) element.style.removeProperty(property);
    });
  });
}

/** The gap a row keeps beside an element, and the side it is on: folded
 *  with the element, so nothing snaps when it is placed or taken away. */
const gapBeside = (element: HTMLElement): { readonly side: "marginLeft" | "marginRight"; readonly gap: number } => {
  const row = element.parentElement;
  const gap = row && (element.previousElementSibling || element.nextElementSibling) ? Number.parseFloat(getComputedStyle(row).columnGap) || 0 : 0;
  return { side: element.previousElementSibling ? "marginLeft" : "marginRight", gap };
};

/** Something opening in a row, beside what is there: from nothing to its
 *  own width, fading in — so what stands beside it slides over. */
export function enterSideways(element: HTMLElement): void {
  if (still.matches) return;
  element.style.overflow = "hidden";
  element.style.width = "0px";
  element.style.opacity = "0";
  queueMicrotask(() => {
    // its own width, measured open: squeezed to nothing its contents would read narrower
    element.style.width = "max-content";
    const width = element.offsetWidth;
    element.style.width = "0px";
    const { side, gap } = gapBeside(element);
    void ended(animate(element, { width: [0, width], opacity: [0, 1], [side]: [-gap, 0] }, { duration: 0.22, ease: EASE }), 0.22).then(() => {
      for (const property of ["width", "opacity", "overflow", "margin-left", "margin-right"]) element.style.removeProperty(property);
    });
  });
}

/** Something in a row closing: to no width, fading out — resolves once it is gone. */
export async function leaveSideways(element: HTMLElement | undefined): Promise<void> {
  if (!element || still.matches) return;
  element.style.overflow = "hidden";
  const { side, gap } = gapBeside(element);
  await ended(animate(element, { width: [element.offsetWidth, 0], opacity: [1, 0], [side]: [0, -gap] }, { duration: 0.2, ease: EASE }), 0.2);
}

/** Where a panel in a corner rests while closed: a little lower and smaller, out of sight. */
const SUNK = { y: 14, scale: 0.97 } as const;

/** A panel in a corner opening: it rises from its corner as it fades in.
 *  Call it on the panel as it is placed (a ref); it starts out of sight. */
export function rise(element: HTMLElement): void {
  if (still.matches) return;
  element.style.opacity = "0";
  queueMicrotask(() => {
    void ended(animate(element, { opacity: [0, 1], y: [SUNK.y, 0], scale: [SUNK.scale, 1] }, { duration: 0.22, ease: EASE }), 0.22).then(() => {
      for (const property of ["opacity", "transform"]) element.style.removeProperty(property);
    });
  });
}

/** A panel in a corner closing: it sinks into its corner, fading out —
 *  resolves once it is gone, for the caller to take it away then. */
export async function sink(element: HTMLElement | undefined): Promise<void> {
  if (!element || still.matches) return;
  await ended(animate(element, { opacity: [1, 0], y: [0, SUNK.y], scale: [1, SUNK.scale] }, { duration: 0.18, ease: EASE }), 0.18);
}

/** Something fading in after a wait: the words of a button a panel has just shrunk onto. */
export function arrive(element: Element | null, delay: number): void {
  if (!(element instanceof HTMLElement) || still.matches) return;
  element.style.opacity = "0";
  void ended(animate(element, { opacity: [0, 1] }, { duration: 0.16, delay, ease: EASE }), delay + 0.16).then(() => element.style.removeProperty("opacity"));
}

/** A panel flying in from somewhere else on the page — the comment form it
 *  takes the place of: it starts over that form, its size and place, and
 *  moves and settles into its own, its contents coming in as it lands (they
 *  would be drawn stretched on the way). Call it on the panel as it is placed. */
export function flyIn(element: HTMLElement, from: DOMRect): void {
  if (still.matches) return;
  const contents = [...element.children].filter((child) => child instanceof HTMLElement);
  for (const child of contents) child.style.opacity = "0";
  queueMicrotask(() => {
    const to = element.getBoundingClientRect();
    element.style.transformOrigin = "top left";
    const flight = { x: [from.left - to.left, 0], y: [from.top - to.top, 0], scaleX: [from.width / to.width, 1], scaleY: [from.height / to.height, 1] };
    void ended(animate(element, flight, { duration: 0.42, ease: EASE }), 0.42).then(() => {
      for (const property of ["transform", "transform-origin"]) element.style.removeProperty(property);
    });
    for (const child of contents)
      void ended(animate(child, { opacity: [0, 1] }, { duration: 0.2, delay: 0.26, ease: EASE }), 0.46).then(() => child.style.removeProperty("opacity"));
  });
}

/** A panel's clip as the shape of a button within it, round at its ends: what it grows from and shrinks into. */
const clipTo = (panel: DOMRect, button: DOMRect): string =>
  `inset(${button.top - panel.top}px ${panel.right - button.right}px ${panel.bottom - button.bottom}px ${button.left - panel.left}px round ${button.height / 2}px)`;
/** A panel's clip once open: out past its edges and its shadow, its corners
 *  round with the panel's own, so taking it away changes nothing seen. */
const OPEN_CLIP = "inset(-48px -48px -48px -48px round 58px)";

/** A panel growing out of the button that opens it: cut to the button's
 *  shape where the button stood, then opened out to its own, its contents
 *  coming in once it has room. Call it on the panel as it is placed. */
export function grow(element: HTMLElement, from: DOMRect): void {
  if (still.matches) return;
  const contents = [...element.children].filter((child) => child instanceof HTMLElement);
  for (const child of contents) child.style.opacity = "0";
  // placed by the time the code that made it is done; measured then, before it is drawn
  queueMicrotask(() => {
    const start = clipTo(element.getBoundingClientRect(), from);
    element.style.clipPath = start;
    void ended(animate(element, { clipPath: [start, OPEN_CLIP] }, { duration: 0.34, ease: EASE }), 0.34).then(() => element.style.removeProperty("clip-path"));
    for (const child of contents)
      void ended(animate(child, { opacity: [0, 1] }, { duration: 0.2, delay: 0.1, ease: EASE }), 0.3).then(() => child.style.removeProperty("opacity"));
  });
}

/** A panel shrinking into the button that opens it: its contents go first,
 *  then it closes down to the button's shape where the button stands —
 *  resolves once it is that shape, for the caller to take it away then. */
export async function shrink(element: HTMLElement | undefined, into: DOMRect): Promise<void> {
  if (!element || still.matches) return;
  for (const child of element.children) if (child instanceof HTMLElement) void animate(child, { opacity: [1, 0] }, { duration: 0.1, ease: EASE });
  await ended(animate(element, { clipPath: [OPEN_CLIP, clipTo(element.getBoundingClientRect(), into)] }, { duration: 0.28, ease: [0.4, 0, 0.2, 1] }), 0.28);
}

/** Something closing: to nothing, fading out — resolves once it is gone, for
 *  the caller to take it away then. */
export async function leave(element: HTMLElement | undefined): Promise<void> {
  if (!element || still.matches) return;
  element.style.overflow = "hidden";
  await ended(animate(element, { height: [element.offsetHeight, 0], opacity: [1, 0] }, { duration: 0.2, ease: EASE }), 0.2);
}

/** A `<details>` whose body opens and closes animated: its summary's click
 *  is taken over, the one element after the summary grows in or shrinks
 *  out, and only then does it close. */
export function animateDetails(details: HTMLDetailsElement): void {
  const summary = details.querySelector(":scope > summary");
  summary?.addEventListener("click", (event) => {
    const body = details.querySelector<HTMLElement>(":scope > summary + *");
    if (!body) return;
    event.preventDefault();
    if (!details.open) {
      details.open = true;
      enter(body);
      return;
    }
    void leave(body).then(() => {
      details.open = false;
      for (const property of ["height", "opacity", "overflow"]) body.style.removeProperty(property);
    });
  });
}

/** Where a file's top comes to rest when the page goes to it: under the
 *  window's edge by as much as its header stands off it once stuck (six
 *  spacing steps in styles.css), so the header sits where it stays while reading on. */
const restsAt = (): number => spacePx(6);

/** Take the reader to a section: its top snapped to the top of the window,
 *  not merely brought into view somewhere — the pointer stays on what they
 *  asked for, not on the section above it. */
export function snapToTop(section: Element | null): void {
  if (!section) return;
  const top = section.getBoundingClientRect().top + scrollY - restsAt();
  scrollTo({ top: Math.max(0, top), behavior: still.matches ? "instant" : "smooth" });
}

/** The chevron's turn: a spring, so it swings round and settles rather than
 *  sliding — pointing right for a file folded, down for one open. */
const TURN = { type: "spring", visualDuration: 0.35, bounce: 0.35 } as const;

/** Turn a file's chevron to say which way it goes — down (open) or right
 *  (folded) — on a spring; from where it is, or from `from` when it has
 *  just come and should be seen arriving at it. */
export function turnChevron(chevron: Element | null, open: boolean, from?: boolean): void {
  if (!chevron) return;
  const to = open ? 90 : 0;
  if (still.matches) return void animate(chevron, { rotate: to }, { duration: 0 });
  void animate(chevron, { rotate: from === undefined ? to : [from ? 90 : 0, to] }, TURN);
}

/** A file's mark has landed: its header's words ease to the quieter tone of
 *  a file read (or back to full, unmarked) while its chevron swings round
 *  from open to folded — one beat that says the file is done, not a jump.
 *  The tone is the stylesheet's (`.hunk.viewed .file`); this only eases into it. */
export function markLanded(head: Element | undefined, viewed: boolean): void {
  if (!head || still.matches) return;
  // the chevron's start, written now: the header just drawn shows no frame of where it ends
  const chevron = head.querySelector<HTMLElement>(".chevron");
  if (viewed && chevron) chevron.style.transform = "rotate(90deg)";
  if (viewed) turnChevron(chevron, false, true);
  // the browser's own animation, on from its first frame and leaving nothing
  // behind: once it ends, the tone is the stylesheet's
  for (const part of head.children)
    part.animate([{ opacity: viewed ? 1 : 0.6 }, { opacity: viewed ? 0.6 : 1 }], { duration: 400, easing: `cubic-bezier(${EASE.join(", ")})` });
}
