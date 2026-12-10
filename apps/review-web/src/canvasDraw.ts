import {
  DESIGN_PARTS,
  DEVICES,
  designProblem,
  nextLabel,
  outlineOf,
  problemsOf,
  versionOf,
  type CanvasAuthor,
  type DesignNode,
  type Device,
  type Proposal,
  type Screen,
  type ScreenMeasure,
} from "./canvasData";

// Drawing on a canvas and reading it back, the same wherever an AI does it:
// through collagen's MCP tools (cli services/Mcp) or through the canvas
// page's own tools, which a browser's agent calls over WebMCP
// (components/Canvas). Each answers with what happened, or what is wrong
// as text ("no proposal …"), for its caller to pass on.

/** The most screens one proposal's flow holds. */
export const MAX_FLOW = 12;
/** The longest page a screen may run to, in canvas units. */
export const MAX_PAGE = 6000;

/** How a screen's design is written, for whoever draws one. */
export const DRAW_HOW: ReadonlyArray<string> = [
  "Each screen's 'design' is a tree of parts, never markup: { type, ...what it takes, style?, id? }, where 'id' names a part so the readback points at it, and style is CSS values for that part (\"style\": { \"background\": \"#111\", \"borderRadius\": 12 }). The root fills the device's viewport (desktop 1280x800, tablet 834x1112, mobile 390x844); 'height' makes a page longer than that, the fold marked. Draw the whole screen, the way a designer would: its bars, its navigation, real-looking content (names, titles, counts), not a few controls. It is a picture of the screen, not a working one. The parts:",
  ...Object.entries(DESIGN_PARTS).map(([type, takes]) => `- ${type}: ${takes}`),
];

export interface ScreenInput {
  readonly name: string;
  readonly device?: Device;
  readonly theme?: "light" | "dark";
  readonly height?: number;
  readonly design: unknown;
}

export interface ProposalInput {
  readonly title: string;
  readonly note?: string;
  readonly basedOn?: ReadonlyArray<string>;
  readonly screens: ReadonlyArray<ScreenInput>;
}

export interface SetScreenInput extends ScreenInput {
  /** The proposal's label. */
  readonly proposal: string;
  /** Its place in the flow, from 0, for a new screen. */
  readonly position?: number;
}

const sameName = (name: string, other: string) => name.trim().toLowerCase() === other.trim().toLowerCase();

/** A screen's design as it was sent: its tree, or what is wrong with it. */
export function designOf(value: unknown): DesignNode | string {
  // some callers send an object argument as its JSON
  let tree = value;
  if (typeof tree === "string") {
    try {
      tree = JSON.parse(tree);
    } catch {
      return "design is not JSON";
    }
  }
  return designProblem(tree) ?? (tree as DesignNode);
}

const pageHeight = (height: number | undefined) => (height ? { height: Math.min(MAX_PAGE, Math.round(height)) } : {});

/** A new proposal and its screens, ready to put on the canvas. */
export function draftProposal(input: ProposalInput, existing: ReadonlyArray<Proposal>, by: CanvasAuthor, now: Date): { proposal: Proposal; screens: ReadonlyArray<Screen> } | string {
  if (!Array.isArray(input.screens) || input.screens.length === 0) return "a proposal needs at least one screen";
  if (input.screens.length > MAX_FLOW) return `more than ${MAX_FLOW} screens — split the flow over proposals`;
  const trees: DesignNode[] = [];
  for (const [index, screen] of input.screens.entries()) {
    const tree = designOf(screen.design);
    if (typeof tree === "string") return `screens[${index}] "${screen.name}": ${tree}`;
    trees.push(tree);
  }
  const basedOn: string[] = [];
  for (const label of input.basedOn ?? []) {
    const found = existing.find((each) => sameName(each.label, label));
    if (!found) return `no proposal "${label}" — there are ${existing.map((each) => each.label).join(", ") || "none"}`;
    basedOn.push(found.label);
  }
  const proposal: Proposal = {
    id: crypto.randomUUID(),
    label: nextLabel(existing, basedOn),
    title: String(input.title ?? "").trim() || "Untitled",
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
    basedOn,
    by,
    at: now.toISOString(),
  };
  const screens: Screen[] = input.screens.map((screen, order) => ({
    id: crypto.randomUUID(),
    proposal: proposal.id,
    order,
    name: String(screen.name ?? "").trim() || `Screen ${order + 1}`,
    device: screen.device ?? "desktop",
    ...pageHeight(screen.height),
    theme: screen.theme ?? "light",
    tree: trees[order]!,
    by,
    at: new Date(now.getTime() + order).toISOString(),
  }));
  return { proposal, screens };
}

/** A screen drawn or redrawn on a proposal, and the screens it moves along
 *  the flow to make room for it. */
export function draftScreen(
  input: SetScreenInput,
  proposals: ReadonlyArray<Proposal>,
  screens: ReadonlyArray<Screen>,
  by: CanvasAuthor,
  now: Date,
): { proposal: Proposal; screen: Screen; moved: ReadonlyArray<Screen>; redrawn: boolean } | string {
  const proposal = proposals.find((each) => sameName(each.label, String(input.proposal ?? "")));
  if (!proposal) return `no proposal "${input.proposal}" — there are ${proposals.map((each) => each.label).join(", ") || "none"}`;
  const tree = designOf(input.design);
  if (typeof tree === "string") return tree;
  const flow = screens.filter((screen) => screen.proposal === proposal.id);
  const old = flow.find((screen) => sameName(screen.name, String(input.name ?? "")));
  if (!old && flow.length >= MAX_FLOW) return `${proposal.label} has ${MAX_FLOW} screens already`;
  const position = input.position === undefined ? undefined : Math.max(0, Math.min(flow.length, Math.round(input.position)));
  // a new place in the flow moves the screens from there on along by one
  const moved = !old && position !== undefined ? flow.filter((each) => each.order >= position).map((each) => ({ ...each, order: each.order + 1 })) : [];
  const screen: Screen = {
    id: old?.id ?? crypto.randomUUID(),
    proposal: proposal.id,
    order: old?.order ?? position ?? Math.max(-1, ...flow.map((each) => each.order)) + 1,
    name: old?.name ?? (String(input.name ?? "").trim() || `Screen ${flow.length + 1}`),
    device: input.device ?? old?.device ?? "desktop",
    ...pageHeight(input.height ?? old?.height),
    theme: input.theme ?? old?.theme ?? "light",
    tree,
    by,
    at: old?.at ?? now.toISOString(),
  };
  return { proposal, screen, moved, redrawn: old !== undefined };
}

/** The screen a "label/name" reference names ("A/Home"). */
export function findScreen(ref: string, proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>): { proposal: Proposal; screen: Screen } | string {
  const [label = "", name = ""] = String(ref ?? "")
    .split("/")
    .map((part) => part.trim());
  const proposal = proposals.find((each) => sameName(each.label, label));
  const screen = proposal && screens.find((each) => each.proposal === proposal.id && sameName(each.name, name));
  if (proposal && screen) return { proposal, screen };
  const first = proposals[0];
  return `no screen "${ref}" — name it as label/screen, like "${first?.label ?? "A"}/${screens.find((each) => each.proposal === first?.id)?.name ?? "Home"}"`;
}

/** Whether a screen's measure is of the version on the canvas now. */
export const measuredNow = (screen: Screen, measure: ScreenMeasure | undefined): measure is ScreenMeasure => measure !== undefined && measure.version === versionOf(screen);

/** How a screen came out, as text: its device, what is wrong, then every
 *  part as it was measured; with 'design', the tree it was drawn from. */
export function screenReadback(proposal: Proposal, screen: Screen, measure: ScreenMeasure | undefined, design: boolean, notMeasured: string): string {
  const size = DEVICES[screen.device];
  const head = `${proposal.label} · ${screen.name}: ${screen.device} ${size.width}×${Math.max(size.height, screen.height ?? 0)}${screen.height ? ` (fold at ${size.height})` : ""}, ${screen.theme}`;
  const parts = design ? [`drawn from: ${JSON.stringify(screen.tree)}`] : [];
  if (!measuredNow(screen, measure)) return [head, notMeasured, ...parts].join("\n");
  const problems = problemsOf(screen, measure);
  return [head, ...(problems.length === 0 ? ["fits: nothing squeezed, sticking out or cut off"] : ["wrong:", ...problems.map((problem) => `  - ${problem}`)]), "as it came out (width×height @x,y in the screen):", ...outlineOf(measure), ...parts].join("\n");
}

/** A screen's verdict in one line: fits, or what is wrong. */
export function screenVerdict(proposal: Proposal, screen: Screen, measure: ScreenMeasure | undefined): string {
  if (!measuredNow(screen, measure)) return `${proposal.label} · ${screen.name}: not measured yet`;
  const problems = problemsOf(screen, measure);
  return problems.length === 0 ? `${proposal.label} · ${screen.name}: fits` : [`${proposal.label} · ${screen.name}:`, ...problems.map((problem) => `  - ${problem}`)].join("\n");
}

/** What is on a canvas: its proposals in the order they were made, each
 *  with its screens in flow order. */
export function canvasLines(proposals: ReadonlyArray<Proposal>, screens: ReadonlyArray<Screen>): ReadonlyArray<string> {
  return [...proposals]
    .sort((left, other) => left.at.localeCompare(other.at))
    .flatMap((proposal) => [
      `${proposal.label} "${proposal.title}"${proposal.basedOn.length > 0 ? ` on ${proposal.basedOn.join(", ")}` : ""}, by ${proposal.by.agent ? `${proposal.by.agent} for ${proposal.by.name}` : proposal.by.name}${proposal.note ? ` — ${proposal.note}` : ""}`,
      `  ${
        screens
          .filter((screen) => screen.proposal === proposal.id)
          .sort((left, other) => left.order - other.order)
          .map((screen) => `${screen.name} (${screen.device}${screen.theme === "dark" ? ", dark" : ""})`)
          .join(" → ") || "no screens"
      }`,
    ]);
}
