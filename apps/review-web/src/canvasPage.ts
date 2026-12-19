import { partKey, type DesignPart, type PartMeasure, type Screen, type ScreenMeasure, type StickerElement } from "~/canvasData";

// A screen as a page of its own: its HTML and CSS, with the canvas's shared
// parts put in where it names them, in a sandboxed frame. Nothing in it
// runs or loads: the frame allows no scripts and its policy no network, and
// what could reach out (scripts, frames, links to stylesheets, refreshes)
// is taken out before it is shown, since the HTML comes from any member's
// AI. The page reads the frame's document to measure it.

const DROPPED = "script, iframe, frame, frameset, object, embed, link, meta, base, portal";
const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:";
const MOST_NESTED = 8;
const LABEL_MAX = 40;

/** What every screen starts from, under the parts' CSS and its own. */
const BASE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; }
body { min-height: 100vh; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; font-size: 14px; line-height: 1.4; background: Canvas; color: CanvasText; }
[data-part] { display: contents; }
[data-ph] { position: relative; display: grid; grid-template-rows: minmax(0, 1fr); overflow: hidden; background: linear-gradient(135deg, hsl(var(--ph-hue) 55% 62%), hsl(calc(var(--ph-hue) + 40) 58% 40%)); }
[data-ph]::after { content: attr(data-ph); grid-area: 1 / 1; align-self: end; margin: 0 8px 6px; font: 500 11px/1.3 ui-sans-serif, system-ui, sans-serif; color: #fff; text-shadow: 0 1px 2px rgb(0 0 0 / 0.4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`;

const escaped = (value: string) => value.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** A part's HTML with what the <part> says put in: {{title}} is its title attribute. */
const filledIn = (html: string, used: Element) => html.replace(/\{\{\s*([a-z][\w-]*)\s*\}\}/gi, (_whole, name: string) => escaped(used.getAttribute(name) ?? ""));

/** A colour of its own for each placeholder's label, the same wherever it is drawn. */
function hueOf(label: string): number {
  let hash = 0;
  for (const letter of label) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return hash % 360;
}

/** The screen's body with parts put in, placeholders coloured and
 *  everything that could run or load taken out. */
function bodyOf(html: string, parts: ReadonlyMap<string, DesignPart>, parser: DOMParser): string {
  const document = parser.parseFromString(`<!doctype html><body>${html}</body>`, "text/html");
  const fill = (root: ParentNode, depth: number) => {
    for (const used of [...root.querySelectorAll("part")]) {
      const name = partKey(used.getAttribute("name") ?? "");
      const part = parts.get(name);
      // not a div: the frame parses the page again, and a div inside a <p> would close it
      const wrapper = document.createElement("x-part");
      wrapper.setAttribute("data-part", name);
      for (const attribute of [...used.attributes]) if (attribute.name !== "name") wrapper.setAttribute(attribute.name, attribute.value);
      if (part?.html && depth < MOST_NESTED) {
        const inner = parser.parseFromString(`<!doctype html><body>${filledIn(part.html, used)}</body>`, "text/html").body;
        const slot = inner.querySelector("slot");
        if (slot) slot.replaceWith(...used.childNodes);
        wrapper.append(...[...inner.childNodes].map((node) => document.importNode(node, true)));
        fill(wrapper, depth + 1);
      } else wrapper.append(...used.childNodes);
      used.replaceWith(wrapper);
    }
  };
  fill(document.body, 0);
  for (const element of [...document.body.querySelectorAll(DROPPED)]) element.remove();
  for (const element of document.body.querySelectorAll("*")) {
    for (const attribute of [...element.attributes]) if (/^on/i.test(attribute.name) || /^\s*javascript:/i.test(attribute.value)) element.removeAttribute(attribute.name);
    const placeholder = element.getAttribute("data-ph");
    if (placeholder !== null) (element as HTMLElement).style.setProperty("--ph-hue", String(hueOf(placeholder)));
  }
  return document.body.innerHTML;
}

/** The whole document a screen's frame shows. */
export function pageOf(screen: Pick<Screen, "html" | "css" | "theme">, parts: ReadonlyArray<DesignPart>): string {
  const parser = new DOMParser();
  const byName = new Map(parts.map((part) => [partKey(part.name), part]));
  // a style element ends only at its closing tag: an AI's CSS cannot open markup of its own
  const style = (css: string) => `<style>${css.replace(/<\/style/gi, "<\\/style")}</style>`;
  const shared = parts.map((part) => part.css ?? "").join("\n");
  return `<!doctype html><html data-theme="${screen.theme}" style="color-scheme: ${screen.theme}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLICY}">${style(BASE_CSS)}${style(shared)}${style(screen.css ?? "")}</head><body>${bodyOf(screen.html, byName, parser)}</body></html>`;
}

const LANDMARKS = new Set(["header", "nav", "main", "aside", "footer", "section", "article", "h1", "h2", "h3", "form", "dialog"]);

/** How an element is written, the way an AI would find it: tag, id, first classes. */
export function nameOf(element: Element): string {
  const tag = element.tagName.toLowerCase();
  const id = element.id ? `#${element.id}` : "";
  const classes = [...element.classList]
    .slice(0, 2)
    .map((name) => `.${name}`)
    .join("");
  return `${tag}${id}${classes}`;
}

/** An element's own text, or what it shows, cut short. */
export function labelOf(element: Element): string | undefined {
  const said =
    element.getAttribute("data-ph") ??
    element.getAttribute("aria-label") ??
    element.getAttribute("placeholder") ??
    element.getAttribute("alt") ??
    [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join(" ");
  const text = said?.replace(/\s+/g, " ").trim();
  return text ? (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text) : undefined;
}

/** The element under a point of a drawn page, for a sticker put there: null
 *  when it is the page itself, or so big it is as good as the whole screen. */
export function elementUnder(document: Document, left: number, top: number): StickerElement | null {
  const view = document.defaultView!;
  const under = document.elementFromPoint(left, top);
  if (!under || under === document.body || under === document.documentElement) return null;
  // a line of an icon means the icon
  const element = under.closest("svg") ?? under;
  const rect = element.getBoundingClientRect();
  if (rect.width * rect.height >= view.innerWidth * view.innerHeight * 0.8) return null;
  const path: number[] = [];
  for (let at: Element | null = element; at && at !== document.body; at = at.parentElement) path.unshift(at.parentElement ? [...at.parentElement.children].indexOf(at) : 0);
  // innerText keeps the break between blocks that textContent runs together ("channelsSubscriptions")
  const text = labelOf(element) ?? (element instanceof view.HTMLElement ? element.innerText : element.textContent)?.replace(/\s+/g, " ").trim();
  const label = text ? (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text) : undefined;
  const part = element.closest("[data-part]")?.getAttribute("data-part") ?? undefined;
  return { path: path.join("."), name: nameOf(element), ...(label ? { label } : {}), ...(part ? { part } : {}) };
}

const scrolls = (style: CSSStyleDeclaration) => /auto|scroll/.test(style.overflowX + style.overflowY);
const clips = (style: CSSStyleDeclaration) => /hidden|clip/.test(style.overflowX + style.overflowY);

/** A drawn page measured: every element's box in the page, what is wrong
 *  with it, and which of them are its landmarks. */
export function measurePage(document: Document, version: string, shownHeight: number): ScreenMeasure {
  const view = document.defaultView!;
  const parts: PartMeasure[] = [];
  const boxes = new Map<Element, DOMRect>();
  /** Elements that clip and have said so once: a row of chips cut at its end is one line, not one per chip. */
  const saidClipping = new Set<Element>();
  const rectOf = (element: Element) => {
    let rect = boxes.get(element);
    if (!rect) boxes.set(element, (rect = element.getBoundingClientRect()));
    return rect;
  };
  const walk = (element: Element, path: string, depth: number, holder: Element | null, clipper: Element | null, inScroll: boolean, reported: boolean) => {
    const style = view.getComputedStyle(element);
    const wrapper = element.hasAttribute("data-part") && style.display === "contents";
    let childDepth = depth;
    let childReported = reported;
    let childHolder = holder;
    let childClipper = clipper;
    let childScroll = inScroll;
    const drawn = !wrapper && style.display !== "none" && style.visibility !== "hidden";
    const rect = drawn ? rectOf(element) : null;
    if (drawn && rect && (rect.width > 0 || rect.height > 0)) {
      const fromPart = element.parentElement?.hasAttribute("data-part") && element.parentElement.firstElementChild === element ? element.parentElement.getAttribute("data-part")! : undefined;
      const positioned = style.position === "absolute" || style.position === "fixed";
      const text = labelOf(element);
      const truncated = style.textOverflow === "ellipsis" || style.webkitLineClamp !== "none";
      const squeezed = text && !truncated && !scrolls(style) && style.display !== "inline" ? Math.round(element.scrollWidth - element.clientWidth) : 0;
      const holderRect = holder && !positioned ? rectOf(holder) : null;
      const outside = holderRect ? Math.round(Math.max(holderRect.left - rect.left, rect.right - holderRect.right, 0)) : 0;
      const clipRect = clipper && clipper !== holder ? rectOf(clipper) : null;
      const clipped = clipRect && !saidClipping.has(clipper!) ? Math.round(Math.max(clipRect.left - rect.left, rect.right - clipRect.right, 0)) : 0;
      if (clipped > 1) saidClipping.add(clipper!);
      // cut off: wholly below the end, or a small thing cut through; a long column running past the end is the page's length, said once
      const cut = !inScroll && style.position !== "fixed" && rect.height > 0 && (rect.top >= shownHeight || (rect.bottom > shownHeight + 1 && rect.height < shownHeight / 2));
      // an icon or a dot is no landmark, even when it is a part
      const sizable = rect.width >= 32 || rect.height >= 32;
      const landmark = element.id !== "" || (sizable && (fromPart !== undefined || LANDMARKS.has(element.tagName.toLowerCase())));
      // a problem is said once, for the outermost element it shows in
      const problem = !reported && (squeezed > 1 || outside > 1 || clipped > 1 || cut);
      if (landmark || problem) {
        parts.push({
          path,
          name: nameOf(element),
          ...(fromPart ? { part: fromPart } : {}),
          ...(text ? { label: text } : {}),
          x: Math.round(rect.left),
          y: Math.round(rect.top + view.scrollY),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          ...(problem && squeezed > 1 ? { squeezed } : {}),
          ...(problem && outside > 1 ? { outside } : {}),
          ...(problem && clipped > 1 ? { clipped } : {}),
          ...(problem && cut ? { cut: true } : {}),
          ...(landmark ? { landmark: true, depth } : {}),
        });
      }
      if (landmark) childDepth = depth + 1;
      if (problem) childReported = true;
      childHolder = scrolls(style) || clips(style) ? null : element;
      if (clips(style) && !scrolls(style)) childClipper = element;
      // what scrolls is bounded by its scroller, never cut by a clipper further out
      if (scrolls(style)) {
        childScroll = true;
        childClipper = null;
      }
    }
    [...element.children].forEach((child, index) => walk(child, path === "" ? String(index) : `${path}.${index}`, childDepth, childHolder, childClipper, childScroll, childReported));
  };
  [...document.body.children].forEach((child, index) => walk(child, String(index), 0, null, null, false, false));
  const root = document.documentElement;
  // where the content ends: the frame's own height hides a page shorter than its screen
  const contentEnd = Math.max(0, ...[...document.body.children].filter((child) => view.getComputedStyle(child).position !== "fixed").map((child) => child.getBoundingClientRect().bottom + view.scrollY));
  return { version, contentHeight: Math.max(root.scrollHeight, document.body.scrollHeight), contentWidth: root.scrollWidth, contentEnd: Math.round(contentEnd), parts, at: new Date().toISOString() };
}
