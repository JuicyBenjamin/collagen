import { Schema } from "effect";

// What a change does, as its author's agent sees it, for a reader who has
// not opened the code: one line on what it achieves, then its few parts,
// each one picture in one notation. A node names its kind and collagen
// draws the kind's shape, so every Visual reads the same: an element is a
// box (and holds what is in it), an action a pill, a state a rounded box, a
// function a box with double sides (its contract a click away), a branch a
// diamond. Links lead from one to the next; a failing one is dashed.

/** How short a Visual stays: words per box, boxes per picture. */
export const VISUAL_LIMITS = {
  achieves: 100,
  parts: 5,
  title: 40,
  label: 40,
  does: 60,
  before: 100,
  nodes: 12,
  links: 16,
  takes: 8,
  refuses: 5,
} as const;

/** What each node is, and so its shape. */
export const VISUAL_KINDS = ["element", "action", "state", "function", "branch"] as const;

/** Where a picture starts and ends, drawn as UML's dot and ringed dot: a
 *  link from "start" or to "end". Never a node's id. */
export const VISUAL_ENDS = ["start", "end"] as const;

/** A function's contract, as a caller meets it. */
export const VisualContract = Schema.Struct({
  takes: Schema.Array(Schema.Struct({ name: Schema.String, what: Schema.String })),
  gives: Schema.String,
  refuses: Schema.Array(Schema.String),
});
export type VisualContract = typeof VisualContract.Type;

/** One thing in a picture, in real words. `in`: the element that holds it.
 *  `change`: what the change did to it; unchanged when left out. */
export const VisualNode = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(VISUAL_KINDS),
  label: Schema.String,
  in: Schema.optional(Schema.String),
  change: Schema.optional(Schema.Literals(["new", "changed", "removed"])),
  contract: Schema.optional(VisualContract),
});
export type VisualNode = typeof VisualNode.Type;

/** One leads to the other: what takes it, when that adds something (a
 *  branch's outcome always does), and whether it is the way something fails. */
export const VisualLink = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  label: Schema.optional(Schema.String),
  fails: Schema.optional(Schema.Boolean),
});
export type VisualLink = typeof VisualLink.Type;

/** One of the change's few functions, as one picture. Tied to its code
 *  (paths, `path:line`) and its decision (d1, f2); `before`, where the
 *  change altered it: how it was, in a line. */
export const VisualPart = Schema.Struct({
  title: Schema.String,
  code: Schema.optional(Schema.Array(Schema.String)),
  decision: Schema.optional(Schema.String),
  before: Schema.optional(Schema.String),
  nodes: Schema.Array(VisualNode),
  links: Schema.Array(VisualLink),
});
export type VisualPart = typeof VisualPart.Type;

/** A review's Visual. */
export const ReviewVisual = Schema.Struct({
  achieves: Schema.String,
  parts: Schema.Array(VisualPart),
});
export type ReviewVisual = typeof ReviewVisual.Type;

/** Everything wrong with a Visual before it goes on a review, said for the
 *  agent that drew it: over a limit, or pointing at what is not there.
 *  `decisions`: the review's decision and fork ids. None, and it is drawn. */
export const visualProblems = (visual: ReviewVisual, decisions: ReadonlySet<string>): ReadonlyArray<string> => {
  const problems: Array<string> = [];
  const long = (where: string, text: string, most: number) => {
    if (text.length > most) problems.push(`${where}: ${text.length} characters, at most ${most}`);
  };
  const many = (where: string, count: number, most: number) => {
    if (count > most) problems.push(`${where}: ${count}, at most ${most}`);
  };
  long("achieves", visual.achieves, VISUAL_LIMITS.achieves);
  if (visual.parts.length === 0) problems.push("no parts: name what the change can do");
  many("parts", visual.parts.length, VISUAL_LIMITS.parts);
  visual.parts.forEach((part, index) => {
    const where = `part ${index + 1} "${part.title}"`;
    long(`${where} title`, part.title, VISUAL_LIMITS.title);
    if (part.decision !== undefined && !decisions.has(part.decision)) problems.push(`${where}: decision "${part.decision}" is not on the review`);
    if (part.before !== undefined) long(`${where} before`, part.before, VISUAL_LIMITS.before);
    if (part.nodes.length === 0) problems.push(`${where}: no nodes`);
    many(`${where} nodes`, part.nodes.length, VISUAL_LIMITS.nodes);
    many(`${where} links`, part.links.length, VISUAL_LIMITS.links);
    const byId = new Map(part.nodes.map((node) => [node.id, node]));
    const seen = new Set<string>();
    for (const node of part.nodes) {
      const which = `${where}, "${node.id}"`;
      if (seen.has(node.id)) problems.push(`${which} is given twice`);
      seen.add(node.id);
      if ((VISUAL_ENDS as ReadonlyArray<string>).includes(node.id)) problems.push(`${which}: "start" and "end" are the picture's ends, not a node's id`);
      long(which, node.label, VISUAL_LIMITS.label);
      if (node.in !== undefined) {
        const holder = byId.get(node.in);
        if (holder?.kind !== "element") problems.push(`${which}: in "${node.in}", which is not an element here`);
        // an element held, however deep, by itself
        let up = holder;
        for (let depth = 0; up?.in !== undefined && depth <= part.nodes.length; depth += 1) {
          if (up.in === node.id) {
            problems.push(`${which}: holds itself`);
            break;
          }
          up = byId.get(up.in);
        }
      }
      if (node.contract !== undefined) {
        if (node.kind !== "function") problems.push(`${which}: only a function has a contract`);
        many(`${which} takes`, node.contract.takes.length, VISUAL_LIMITS.takes);
        many(`${which} refuses`, node.contract.refuses.length, VISUAL_LIMITS.refuses);
        for (const take of node.contract.takes) long(`${which}, takes "${take.name}"`, take.what, VISUAL_LIMITS.does);
        long(`${which} gives`, node.contract.gives, VISUAL_LIMITS.does);
        for (const refusal of node.contract.refuses) long(`${which} refuses`, refusal, VISUAL_LIMITS.does);
      }
    }
    for (const link of part.links) {
      const which = `${where}, link ${link.from} to ${link.to}`;
      if (link.from !== "start" && !byId.has(link.from)) problems.push(`${which}: "${link.from}" is not a node${link.from === "end" ? " (nothing leaves the end)" : ""}`);
      if (link.to !== "end" && !byId.has(link.to)) problems.push(`${which}: "${link.to}" is not a node${link.to === "start" ? " (nothing leads to the start)" : ""}`);
      if (link.label !== undefined) long(which, link.label, VISUAL_LIMITS.label);
    }
    for (const node of part.nodes.filter((node) => node.kind === "branch")) {
      const out = part.links.filter((link) => link.from === node.id);
      if (out.length < 2 || out.some((link) => link.label === undefined)) problems.push(`${where}, branch "${node.id}": two ways out at least, each labelled with its outcome`);
    }
  });
  return problems;
};
