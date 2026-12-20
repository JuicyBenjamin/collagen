import { Schema } from "effect";

// What a change does, for a reader who never opens the code: the answers to
// a few questions collagen asks, in fixed slots, nothing else.
//   What can someone do now that they could not before?  -> does
//   How, step by step?  -> uses: each step what they SEE, what they DO, what they GET
//   What can go wrong, and what do they see then?  -> each use's fails
//   Who calls what, with what, and what comes back?  -> calls (a tool, an API)
// Every word a person sees in a slot is a string that is in the code (its
// `at` file on the review's branch); collagen checks it there and refuses
// the Visual when it is not. The page draws each slot as its kind's shape.

/** How short a Visual stays. */
export const VISUAL_LIMITS = {
  does: 100,
  uses: 3,
  calls: 3,
  title: 40,
  label: 40,
  steps: 4,
  fails: 3,
  words: 60,
  takes: 8,
  refuses: 5,
} as const;

/** Words on screen, as the code has them, and the file that has them. */
export const VisualSpot = Schema.Struct({ label: Schema.String, at: Schema.String });
export type VisualSpot = typeof VisualSpot.Type;

/** One step: what they see, the one thing they do, and what they get: what
 *  is on screen afterwards that was not. */
export const VisualStep = Schema.Struct({ see: VisualSpot, do: VisualSpot, get: VisualSpot });
export type VisualStep = typeof VisualStep.Type;

/** A kind of failure: on which step's action (1 is the first), when (the
 *  cause, a few words), what they see then, and the code that does it. */
export const VisualFailure = Schema.Struct({ on: Schema.Number, when: Schema.String, shows: Schema.String, at: Schema.String });
export type VisualFailure = typeof VisualFailure.Type;

/** One thing someone can do, step by step, and what can go wrong. */
export const VisualUse = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  steps: Schema.Array(VisualStep),
  fails: Schema.optional(Schema.Array(VisualFailure)),
});
export type VisualUse = typeof VisualUse.Type;

/** A tool or API as its caller meets it: its name as the code has it, who
 *  calls it, what goes in, what comes back, what is refused. */
export const VisualCall = Schema.Struct({
  name: VisualSpot,
  by: Schema.String,
  decision: Schema.optional(Schema.String),
  takes: Schema.Array(Schema.Struct({ name: Schema.String, what: Schema.String })),
  gives: Schema.String,
  refuses: Schema.Array(Schema.String),
});
export type VisualCall = typeof VisualCall.Type;

/** A review's Visual. */
export const ReviewVisual = Schema.Struct({
  does: Schema.String,
  uses: Schema.optional(Schema.Array(VisualUse)),
  calls: Schema.optional(Schema.Array(VisualCall)),
});
export type ReviewVisual = typeof ReviewVisual.Type;

// a sentence about a thing, not what someone does: "The list…", "It…"
const NOT_A_VERB = new Set(["a", "an", "the", "this", "that", "these", "those", "it", "its", "there", "now"]);
// how a drawing is made, never what a change does; and ids a reader cannot read
const INTERNAL = /\b(screens?|flows?|moments?|nodes?|elements?|states?|pictures?|diagrams?|notation|slots?|panels?)\b|\b[dfu]\d+\b/i;

/** Everything wrong with a Visual that its words alone show, said for the
 *  agent that wrote it, slot by slot. `decisions`: the review's decision
 *  and fork ids. Whether each spot is in the code is checked apart, where
 *  the code is (see `visualSpots`). None, and it is drawn. */
export const visualProblems = (visual: ReviewVisual, decisions: ReadonlySet<string>): ReadonlyArray<string> => {
  const problems: Array<string> = [];
  const long = (where: string, text: string, most: number) => {
    if (text.trim().length === 0) problems.push(`${where}: empty`);
    if (text.length > most) problems.push(`${where}: ${text.length} characters, at most ${most}`);
  };
  const many = (where: string, count: number, most: number) => {
    if (count > most) problems.push(`${where}: ${count}, at most ${most}`);
  };
  // free words: what a reader reads, never how it is drawn
  const said = (where: string, text: string, most: number) => {
    long(where, text, most);
    const internal = INTERNAL.exec(text);
    if (internal) problems.push(`${where}: "${internal[0]}" says how it is drawn or names an id; say what a person does or sees`);
  };
  const tied = (where: string, decision: string | undefined) => {
    if (decision !== undefined && !decisions.has(decision)) problems.push(`${where}: decision "${decision}" is not on the review`);
  };
  const spot = (where: string, given: VisualSpot) => {
    long(`${where} label`, given.label, VISUAL_LIMITS.label);
    if (given.at.trim().length === 0) problems.push(`${where}: no 'at', the file whose code shows "${given.label}"`);
  };
  said("does", visual.does, VISUAL_LIMITS.does);
  const first = visual.does.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (NOT_A_VERB.has(first)) problems.push(`does: starts with "${first}"; start with what someone can do now ("Say…", "Open…")`);
  const uses = visual.uses ?? [];
  const calls = visual.calls ?? [];
  if (uses.length === 0 && calls.length === 0) problems.push("nothing to draw: give 'uses' (what a person does, step by step) or 'calls' (a tool or API)");
  many("uses", uses.length, VISUAL_LIMITS.uses);
  many("calls", calls.length, VISUAL_LIMITS.calls);
  uses.forEach((use, index) => {
    const where = `use ${index + 1} "${use.title}"`;
    said(`${where} title`, use.title, VISUAL_LIMITS.title);
    tied(where, use.decision);
    if (use.steps.length === 0) problems.push(`${where}: no steps`);
    many(`${where} steps`, use.steps.length, VISUAL_LIMITS.steps);
    use.steps.forEach((step, at) => {
      const which = `${where}, step ${at + 1}`;
      spot(`${which} see`, step.see);
      spot(`${which} do`, step.do);
      spot(`${which} get`, step.get);
      if (step.get.label.trim().toLowerCase() === step.see.label.trim().toLowerCase()) problems.push(`${which}: gets "${step.get.label}", what they already saw; a step changes what is on screen`);
      const before = use.steps[at - 1];
      if (before && before.see.label === step.see.label && before.do.label === step.do.label) problems.push(`${which}: the same as step ${at}`);
    });
    many(`${where} fails`, use.fails?.length ?? 0, VISUAL_LIMITS.fails);
    for (const fail of use.fails ?? []) {
      const which = `${where}, fails "${fail.when}"`;
      if (!Number.isInteger(fail.on) || fail.on < 1 || fail.on > use.steps.length) problems.push(`${which}: on step ${fail.on}, which is not one of its ${use.steps.length}`);
      said(`${which} when`, fail.when, VISUAL_LIMITS.label);
      said(`${which} shows`, fail.shows, VISUAL_LIMITS.label);
      if (fail.at.trim().length === 0) problems.push(`${which}: no 'at', the file that handles it`);
    }
  });
  calls.forEach((call, index) => {
    const where = `call ${index + 1} "${call.name.label}"`;
    spot(`${where} name`, call.name);
    said(`${where} by`, call.by, VISUAL_LIMITS.label);
    tied(where, call.decision);
    many(`${where} takes`, call.takes.length, VISUAL_LIMITS.takes);
    many(`${where} refuses`, call.refuses.length, VISUAL_LIMITS.refuses);
    for (const take of call.takes) said(`${where}, takes "${take.name}"`, take.what, VISUAL_LIMITS.words);
    said(`${where} gives`, call.gives, VISUAL_LIMITS.words);
    for (const refusal of call.refuses) said(`${where} refuses`, refusal, VISUAL_LIMITS.words);
  });
  return problems;
};

/** Every spot whose words must be in the code: where it is in the Visual,
 *  the words, and the file. */
export const visualSpots = (visual: ReviewVisual): ReadonlyArray<{ readonly where: string; readonly label: string; readonly at: string }> => [
  ...(visual.uses ?? []).flatMap((use, index) =>
    use.steps.flatMap((step, at) =>
      (["see", "do", "get"] as const).map((slot) => ({ where: `use ${index + 1} "${use.title}", step ${at + 1} ${slot}`, label: step[slot].label, at: step[slot].at })),
    ),
  ),
  ...(visual.calls ?? []).map((call, index) => ({ where: `call ${index + 1} name`, label: call.name.label, at: call.name.at })),
];

/** The Visual read back as plain sentences, from its slots alone: what a
 *  reader with no other context takes from it. */
export const visualReadBack = (visual: ReviewVisual): string =>
  [
    `Someone can now: ${visual.does}`,
    ...(visual.uses ?? []).map((use) =>
      [
        `${use.title}: ${use.steps.map((step) => `they see "${step.see.label}", do "${step.do.label}", and get "${step.get.label}"`).join("; then ")}.`,
        ...(use.fails ?? []).map((fail) => `If ${fail.when.charAt(0).toLowerCase()}${fail.when.slice(1)} at "${use.steps[fail.on - 1]?.do.label ?? "?"}": ${fail.shows}.`),
      ].join(" "),
    ),
    ...(visual.calls ?? []).map((call) => `${call.by} calls ${call.name.label}${call.takes.length > 0 ? ` with ${call.takes.map((take) => take.name).join(", ")}` : ""} and gets ${call.gives}${call.refuses.length > 0 ? `; refused: ${call.refuses.join("; ")}` : ""}.`),
  ].join("\n");
