import { Schema } from "effect";

// What a change does, as its author's agent sees it, for a reader who has
// not opened the code: one line on what it achieves, then its few parts,
// each drawn as the picture that fits it. Data, not a picture: collagen
// lays it out and draws it, and keeps it short by the limits below.

/** How short a Visual stays: words per box, boxes per picture. */
export const VISUAL_LIMITS = {
  achieves: 100,
  parts: 5,
  title: 40,
  label: 40,
  does: 60,
  boxes: 12,
  states: 10,
  moves: 14,
  takes: 8,
  refuses: 5,
} as const;

/** One element of a screen, the element it sits in, and what using it does. */
export const VisualBox = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  in: Schema.optional(Schema.String),
  does: Schema.optional(Schema.String),
});
export type VisualBox = typeof VisualBox.Type;

/** A state a thing can be in; `ends` marks where a flow comes out. */
export const VisualState = Schema.Struct({
  id: Schema.String,
  label: Schema.String,
  ends: Schema.optional(Schema.Literals(["success", "failure"])),
});
export type VisualState = typeof VisualState.Type;

/** A way from one state to another, and what takes it. */
export const VisualMove = Schema.Struct({
  from: Schema.String,
  to: Schema.String,
  on: Schema.optional(Schema.String),
});
export type VisualMove = typeof VisualMove.Type;

/** What a part ties to: its code (paths, `path:line`) and its decision (d1, f2). */
const Ties = {
  title: Schema.String,
  code: Schema.optional(Schema.Array(Schema.String)),
  decision: Schema.optional(Schema.String),
};

/** A screen: its elements, how they nest, what each action does. */
export const VisualElements = Schema.Struct({ kind: Schema.Literal("elements"), ...Ties, boxes: Schema.Array(VisualBox) });
/** A flow: its states, the way through, and each kind of failure once. The first state is where it starts. */
export const VisualFlow = Schema.Struct({ kind: Schema.Literal("flow"), ...Ties, states: Schema.Array(VisualState), moves: Schema.Array(VisualMove) });
/** An API or tool as a caller meets it. */
export const VisualContract = Schema.Struct({
  kind: Schema.Literal("contract"),
  ...Ties,
  name: Schema.String,
  takes: Schema.Array(Schema.Struct({ name: Schema.String, what: Schema.String })),
  gives: Schema.String,
  refuses: Schema.Array(Schema.String),
});

export const VisualPart = Schema.Union([VisualElements, VisualFlow, VisualContract]);
export type VisualPart = typeof VisualPart.Type;

/** A review's Visual. */
export const ReviewVisual = Schema.Struct({
  achieves: Schema.String,
  parts: Schema.Array(VisualPart),
});
export type ReviewVisual = typeof ReviewVisual.Type;

const repeated = (ids: ReadonlyArray<string>): ReadonlyArray<string> => [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];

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
    if (part.kind === "elements") {
      many(`${where} boxes`, part.boxes.length, VISUAL_LIMITS.boxes);
      const ids = new Set(part.boxes.map((box) => box.id));
      for (const id of repeated(part.boxes.map((box) => box.id))) problems.push(`${where}: box "${id}" is given twice`);
      for (const box of part.boxes) {
        long(`${where}, box "${box.id}"`, box.label, VISUAL_LIMITS.label);
        if (box.does !== undefined) long(`${where}, box "${box.id}" does`, box.does, VISUAL_LIMITS.does);
        if (box.in !== undefined && !ids.has(box.in)) problems.push(`${where}: box "${box.id}" is in "${box.in}", which is not one`);
      }
      // nesting runs out at the top: no box inside itself
      const parent = new Map(part.boxes.map((box) => [box.id, box.in]));
      for (const box of part.boxes) {
        const seen = new Set<string>();
        for (let at: string | undefined = box.id; at !== undefined; at = parent.get(at)) {
          if (seen.has(at)) {
            problems.push(`${where}: box "${box.id}" is inside itself`);
            break;
          }
          seen.add(at);
        }
      }
    }
    if (part.kind === "flow") {
      many(`${where} states`, part.states.length, VISUAL_LIMITS.states);
      many(`${where} moves`, part.moves.length, VISUAL_LIMITS.moves);
      if (part.states.length === 0) problems.push(`${where}: no states`);
      const ids = new Set(part.states.map((state) => state.id));
      for (const id of repeated(part.states.map((state) => state.id))) problems.push(`${where}: state "${id}" is given twice`);
      for (const state of part.states) long(`${where}, state "${state.id}"`, state.label, VISUAL_LIMITS.label);
      for (const move of part.moves) {
        for (const end of [move.from, move.to]) if (!ids.has(end)) problems.push(`${where}: a move names state "${end}", which is not one`);
        if (move.on !== undefined) long(`${where}, move ${move.from} to ${move.to}`, move.on, VISUAL_LIMITS.label);
      }
    }
    if (part.kind === "contract") {
      long(`${where} name`, part.name, VISUAL_LIMITS.label);
      many(`${where} takes`, part.takes.length, VISUAL_LIMITS.takes);
      many(`${where} refuses`, part.refuses.length, VISUAL_LIMITS.refuses);
      for (const take of part.takes) long(`${where}, takes "${take.name}"`, take.what, VISUAL_LIMITS.does);
      long(`${where} gives`, part.gives, VISUAL_LIMITS.does);
      for (const refusal of part.refuses) long(`${where} refuses`, refusal, VISUAL_LIMITS.does);
    }
  });
  return problems;
};
