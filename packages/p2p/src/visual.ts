import { Schema } from "effect";

// What a change does, for a reader who never had the conversation behind
// it: three pictures of one scene, in order, each with one sentence.
//   CONTEXT: where this is and how it was, the place with sample content
//   PROBLEM: what was wrong or missing there, marked on that same picture,
//     taken from what the task states (its goal, or a decision), never made up
//   SOLUTION: the same scene now, what was added or removed marked, and how
//     it works drawn by BLOCKS:
//       uses: someone doing it step by step, each step an ELEMENT, an ACTION
//         on it, its RESULT, each shown in its place by an EXAMPLE
//       fails: what can go wrong in a use, and what shows then
//       calls: who calls what tool or API, with what, and what comes back
//       same: what stays the same
//       shapes: a record's fields before and after
//       rules: who may do what, before and now
//       runs: what happens by itself: when, what, what a person notices
//       gone: what was there, and what instead
// Then the reader agrees or disagrees with the approach.
// Every thing in a slot says what it is in plain words, and its label as
// the code has it where it has one; collagen checks each label in its `at`
// file (on the review's branch, or its base for what was there before) and
// refuses the Visual when it is not there. These are the first blocks: a
// part of the change no block holds goes in `missing`, with the block it
// would need, which its author's agent offers to file as an issue on
// collagen's repository. "No block fits" is a right answer; a block filled
// to fit is not.

/** How short a Visual stays. */
export const VISUAL_LIMITS = {
  does: 100,
  uses: 3,
  calls: 3,
  kinds: 3,
  same: 4,
  fields: 10,
  say: 140,
  place: 6,
  missing: 3,
  why: 140,
  slots: 6,
  title: 40,
  label: 40,
  is: 8,
  rows: 4,
  tag: 20,
  steps: 4,
  fails: 3,
  words: 60,
  takes: 8,
  refuses: 5,
} as const;

/** A thing in the change: what it is, in a few plain words ("Button", "The
 *  comment is added to the review"), its label as the code has it where it
 *  has one, and the file that has it. */
export const VisualSpot = Schema.Struct({
  is: Schema.String,
  label: Schema.optional(Schema.String),
  at: Schema.String,
});
export type VisualSpot = typeof VisualSpot.Type;

/** A thing shown in its place: sample content as it looks on screen, made
 *  up, never checked in the code. A title, and its rows: each row's text,
 *  a tag beside it ("Taken"), and `here`: the row the step's action sits on,
 *  or, on a result, the row that is new. */
export const VisualExample = Schema.Struct({
  title: Schema.optional(Schema.String),
  rows: Schema.Array(
    Schema.Struct({
      text: Schema.String,
      tag: Schema.optional(Schema.String),
      here: Schema.optional(Schema.Boolean),
    }),
  ),
});
export type VisualExample = typeof VisualExample.Type;

/** An element or a result: the thing, and an example of it in its place. */
export const VisualScene = Schema.Struct({
  ...VisualSpot.fields,
  example: Schema.optional(VisualExample),
});
export type VisualScene = typeof VisualScene.Type;

/** One step: an element on screen, the one action on it, and its result:
 *  what is on screen afterwards that was not. */
export const VisualStep = Schema.Struct({
  element: VisualScene,
  action: VisualSpot,
  result: VisualScene,
});
export type VisualStep = typeof VisualStep.Type;

/** A kind of failure: on which step's action (1 is the first), when (the
 *  cause, a few words), what they see then, and the code that does it. */
export const VisualFailure = Schema.Struct({
  on: Schema.Number,
  when: Schema.String,
  shows: Schema.String,
  at: Schema.String,
});
export type VisualFailure = typeof VisualFailure.Type;

/** A record's field: what it holds, in plain words, and its name in the code. */
export const VisualField = Schema.Struct({ is: Schema.String, label: Schema.String });
export type VisualField = typeof VisualField.Type;

/** One thing someone can do, where in the product, step by step, and what
 *  can go wrong. */
export const VisualUse = Schema.Struct({
  title: Schema.String,
  where: Schema.String,
  decision: Schema.optional(Schema.String),
  steps: Schema.Array(VisualStep),
  fails: Schema.optional(Schema.Array(VisualFailure)),
});
export type VisualUse = typeof VisualUse.Type;

/** What a call is, as its card names it: a tool an AI calls (MCP), an
 *  endpoint a program calls, a command a person types. */
export const VISUAL_CALL_KINDS = {
  tool: "Tool for AIs",
  endpoint: "API endpoint",
  command: "Command",
} as const;
export type VisualCallKind = keyof typeof VISUAL_CALL_KINDS;

/** What the change did to one thing a call takes, gives or refuses. */
export const VisualCallChange = Schema.Literals(["added", "removed", "unchanged"]);

/** One thing a call takes, gives or refuses, and what the change did to it. */
export const VisualCallItem = Schema.Struct({
  what: Schema.String,
  change: Schema.optional(VisualCallChange),
});
export type VisualCallItem = typeof VisualCallItem.Type;

/** A tool, endpoint or command as its caller meets it: what kind it is, its
 *  name as the code has it, one sentence on who uses it and for what, and
 *  what it takes, gives and refuses, each marked with what the change did
 *  to it; `added`: the whole call is new. Calls drawn before it said what
 *  it is (a 'by', a 'gives' sentence, bare refusals) still read; a new one
 *  is filed in this shape (visualProblems). */
export const VisualCall = Schema.Struct({
  name: VisualSpot,
  kind: Schema.optional(Schema.Literals(["tool", "endpoint", "command"])),
  says: Schema.optional(Schema.String),
  added: Schema.optional(Schema.Boolean),
  by: Schema.optional(Schema.String),
  decision: Schema.optional(Schema.String),
  takes: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      what: Schema.String,
      change: Schema.optional(VisualCallChange),
    }),
  ),
  gives: Schema.Union([Schema.String, Schema.Array(VisualCallItem)]),
  refuses: Schema.Array(Schema.Union([Schema.String, VisualCallItem])),
});
export type VisualCall = typeof VisualCall.Type;

/** A call's gives and refuses as items, whichever shape it was drawn in. */
export const callItems = (call: VisualCall) => ({
  gives: typeof call.gives === "string" ? [{ what: call.gives }] : call.gives,
  refuses: call.refuses.map((refusal) =>
    typeof refusal === "string" ? { what: refusal } : refusal,
  ),
});

/** Nothing a person does changed: what looks and works as before. */
export const VisualSame = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  same: Schema.Array(VisualSpot),
});
export type VisualSame = typeof VisualSame.Type;

/** A record that changes shape: its name as the code has it, its fields
 *  before (on the base) and after (on the branch), and what happens to
 *  what was stored before. */
export const VisualShape = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  name: VisualSpot,
  before: Schema.Array(VisualField),
  after: Schema.Array(VisualField),
  old: Schema.String,
});
export type VisualShape = typeof VisualShape.Type;

/** Who may do what: the action as the code has it, who could before, who
 *  can now. */
export const VisualRule = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  action: VisualSpot,
  before: Schema.String,
  now: Schema.String,
});
export type VisualRule = typeof VisualRule.Type;

/** Something that happens by itself: when, what does it (as the code has
 *  it), and what a person notices. */
export const VisualRun = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  when: Schema.String,
  does: VisualSpot,
  shows: Schema.String,
});
export type VisualRun = typeof VisualRun.Type;

/** Something gone: what was there (as the base's code has it) and what a
 *  person does instead. */
export const VisualGone = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  was: VisualSpot,
  instead: Schema.String,
});
export type VisualGone = typeof VisualGone.Type;

/** A part of the change no block holds: what part, why none holds it,
 *  and the block it would need: its name, what it shows, its slots. */
export const VisualMissing = Schema.Struct({
  part: Schema.String,
  why: Schema.String,
  block: Schema.Struct({
    name: Schema.String,
    shows: Schema.String,
    slots: Schema.Array(Schema.String),
  }),
});
export type VisualMissing = typeof VisualMissing.Type;

/** How a Visual draws the change: its blocks. */
export const VisualBlocks = Schema.Struct({
  uses: Schema.optional(Schema.Array(VisualUse)),
  calls: Schema.optional(Schema.Array(VisualCall)),
  same: Schema.optional(Schema.Array(VisualSame)),
  shapes: Schema.optional(Schema.Array(VisualShape)),
  rules: Schema.optional(Schema.Array(VisualRule)),
  runs: Schema.optional(Schema.Array(VisualRun)),
  gone: Schema.optional(Schema.Array(VisualGone)),
  missing: Schema.optional(Schema.Array(VisualMissing)),
});
export type VisualBlocks = typeof VisualBlocks.Type;

/** A place in the product with sample content, as it looks: where it is
 *  ("A review's page"), a title, and its rows, each with a tag beside it.
 *  On the solution, a row added or removed by the change is marked. */
export const VisualPlace = Schema.Struct({
  where: Schema.String,
  title: Schema.optional(Schema.String),
  rows: Schema.Array(
    Schema.Struct({
      text: Schema.String,
      tag: Schema.optional(Schema.String),
      change: Schema.optional(Schema.Literals(["added", "removed"])),
    }),
  ),
});
export type VisualPlace = typeof VisualPlace.Type;

/** A review's Visual: context, problem, solution. */
export const ReviewVisual = Schema.Struct({
  /** where this is and how it was: one sentence, and the place as it was */
  context: Schema.Struct({ says: Schema.String, place: VisualPlace }),
  /** what was wrong or missing there: one sentence, where it comes from
   *  ("goal", or a decision's id), and its marks on the context's place:
   *  the rows that fail (1 is the first) and what is missing. `new`:
   *  nothing was wrong, this is new, and the sentence says what need it serves. */
  problem: Schema.Struct({
    says: Schema.String,
    from: Schema.String,
    fails: Schema.optional(Schema.Array(Schema.Number)),
    missing: Schema.optional(Schema.Array(Schema.String)),
    new: Schema.optional(Schema.Boolean),
  }),
  /** the change: one sentence, the place now, and how it works */
  solution: Schema.Struct({ says: Schema.String, place: VisualPlace, ...VisualBlocks.fields }),
});
export type ReviewVisual = typeof ReviewVisual.Type;

// what a slot is padded with when no block fits
const FILLER = new Set([
  "n/a",
  "na",
  "none",
  "nothing",
  "-",
  "—",
  "tbd",
  "todo",
  "same",
  "same as before",
  "as before",
  "unchanged",
  "no change",
  "not applicable",
  "unknown",
  "?",
  "...",
  "…",
  "various",
  "etc",
]);
// how a drawing is made, never what a change does; and ids a reader cannot read
const INTERNAL =
  /\b(screens?|flows?|moments?|nodes?|elements?|states?|pictures?|diagrams?|notation|slots?|panels?)\b|\b[dfu]\d+\b/i;

/** Everything wrong with a Visual that its words alone show, said for the
 *  agent that wrote it, slot by slot. `decisions`: the review's decision
 *  and fork ids. Whether each spot is in the code is checked apart, where
 *  the code is (see `visualSpots`). None, and it is drawn. */
export const visualProblems = (
  whole: ReviewVisual,
  decisions: ReadonlySet<string>,
): ReadonlyArray<string> => {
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
    if (internal)
      problems.push(
        `${where}: "${internal[0]}" says how it is drawn or names an id; say what a person does or sees`,
      );
  };
  const tied = (where: string, decision: string | undefined) => {
    if (decision !== undefined && !decisions.has(decision))
      problems.push(`${where}: decision "${decision}" is not on the review`);
  };
  // what a thing is: a few plain words, never its label again
  const is = (where: string, given: { readonly is: string; readonly label?: string }) => {
    said(`${where} is`, given.is, VISUAL_LIMITS.does);
    const words = given.is.trim().split(/\s+/).length;
    if (words > VISUAL_LIMITS.is)
      problems.push(`${where} is: ${words} words, at most ${VISUAL_LIMITS.is}`);
    if (
      given.label !== undefined &&
      given.is.trim().toLowerCase() === given.label.trim().toLowerCase()
    )
      problems.push(
        `${where} is: "${given.is}" is its label again; say what it is ("Button", "Text field", "An option the author did not take")`,
      );
  };
  const spotted = (where: string, given: VisualSpot) => {
    is(where, given);
    if (given.label !== undefined) long(`${where} label`, given.label, VISUAL_LIMITS.label);
    if (given.at.trim().length === 0) problems.push(`${where}: no 'at', the file that has it`);
  };
  // one sentence each: what a reader reads before any picture
  const sentence = (where: string, text: string) => {
    said(where, text, VISUAL_LIMITS.say);
    if (/[.!?]\s+\S/.test(text.trim())) problems.push(`${where}: one sentence, not more`);
  };
  const placed = (where: string, place: VisualPlace) => {
    said(`${where} where`, place.where, VISUAL_LIMITS.label);
    if (place.title !== undefined) long(`${where} title`, place.title, VISUAL_LIMITS.label);
    if (place.rows.length === 0)
      problems.push(`${where}: no rows; show the place with sample content`);
    many(`${where} rows`, place.rows.length, VISUAL_LIMITS.place);
    for (const row of place.rows) {
      long(`${where} row`, row.text, VISUAL_LIMITS.label);
      if (row.tag !== undefined) long(`${where} tag`, row.tag, VISUAL_LIMITS.tag);
    }
  };
  const { context, problem, solution } = whole;
  sentence("context says", context.says);
  placed("context place", context.place);
  if (context.place.rows.some((row) => row.change !== undefined))
    problems.push(
      "context place: a row marked added or removed; the context is how it was, before the change",
    );
  sentence("problem says", problem.says);
  if (problem.from !== "goal" && !decisions.has(problem.from))
    problems.push(
      `problem from: "${problem.from}" is neither "goal" nor a decision on the review; say only a problem the task states`,
    );
  const fails = problem.fails ?? [];
  const lacking = problem.missing ?? [];
  for (const row of fails)
    if (!Number.isInteger(row) || row < 1 || row > context.place.rows.length)
      problems.push(
        `problem fails: row ${row} is not one of the context's ${context.place.rows.length}`,
      );
  many("problem missing", lacking.length, VISUAL_LIMITS.fails);
  for (const text of lacking) long("problem missing", text, VISUAL_LIMITS.label);
  if (problem.new !== true && fails.length === 0 && lacking.length === 0)
    problems.push(
      "problem: mark it on the context: the rows that fail ('fails') or what is missing ('missing'); for something new with nothing wrong before, 'new': true and the need it serves",
    );
  sentence("solution says", solution.says);
  placed("solution place", solution.place);
  if (!solution.place.rows.some((row) => row.change !== undefined))
    problems.push("solution place: mark what the change added or removed");
  const visual = solution;
  const uses = visual.uses ?? [];
  const calls = visual.calls ?? [];
  const parts = visualParts(visual);
  const missing = visual.missing ?? [];
  if (parts.length === 0 && missing.length === 0)
    problems.push(
      "nothing to draw: give a block (uses, calls, same, shapes, rules, runs, gone), or 'missing': the part no block holds and the block it needs",
    );
  many("missing", missing.length, VISUAL_LIMITS.missing);
  missing.forEach((miss, index) => {
    const where = `missing ${index + 1}`;
    long(`${where} part`, miss.part, VISUAL_LIMITS.label);
    long(`${where} why`, miss.why, VISUAL_LIMITS.why);
    long(`${where} block name`, miss.block.name, VISUAL_LIMITS.label);
    long(`${where} block shows`, miss.block.shows, VISUAL_LIMITS.does);
    if (miss.block.slots.length === 0)
      problems.push(`${where} block: name its slots, what an author fills in`);
    many(`${where} block slots`, miss.block.slots.length, VISUAL_LIMITS.slots);
    for (const slot of miss.block.slots) long(`${where} block slot`, slot, VISUAL_LIMITS.label);
  });
  // a block filled to fit: a slot padded, or saying the title again
  const filled = (where: string, title: string, text: string) => {
    const said = text
      .trim()
      .toLowerCase()
      .replace(/[.!]+$/, "");
    if (FILLER.has(said) || said === title.trim().toLowerCase())
      problems.push(
        `${where}: "${text}" looks forced — if no block holds this part, leave the block out and say so in 'missing'`,
      );
  };
  for (const use of uses)
    for (const fail of use.fails ?? []) {
      filled(`use "${use.title}", fails`, use.title, fail.when);
      filled(`use "${use.title}", fails`, use.title, fail.shows);
    }
  for (const call of calls) {
    const named = call.name.label ?? call.name.is;
    for (const give of callItems(call).gives) filled(`call "${named}" gives`, named, give.what);
    for (const take of call.takes) filled(`call "${named}" takes`, named, take.what);
  }
  for (const shape of visual.shapes ?? [])
    filled(`shapes "${shape.title}" old`, shape.title, shape.old);
  for (const rule of visual.rules ?? []) {
    filled(`rules "${rule.title}" before`, rule.title, rule.before);
    filled(`rules "${rule.title}" now`, rule.title, rule.now);
  }
  for (const run of visual.runs ?? []) {
    filled(`runs "${run.title}" when`, run.title, run.when);
    filled(`runs "${run.title}" shows`, run.title, run.shows);
  }
  for (const gone of visual.gone ?? [])
    filled(`gone "${gone.title}" instead`, gone.title, gone.instead);
  many("uses", uses.length, VISUAL_LIMITS.uses);
  many("calls", calls.length, VISUAL_LIMITS.calls);
  for (const kind of ["same", "shapes", "rules", "runs", "gone"] as const)
    many(kind, visual[kind]?.length ?? 0, VISUAL_LIMITS.kinds);
  for (const part of parts)
    if (part.kind !== "uses" && part.kind !== "calls") {
      said(`${part.where} title`, part.title, VISUAL_LIMITS.title);
      tied(part.where, part.decision);
    }
  (visual.same ?? []).forEach((same, index) => {
    if (same.same.length === 0) problems.push(`same ${index + 1}: name what stays the same`);
    many(`same ${index + 1}`, same.same.length, VISUAL_LIMITS.same);
    same.same.forEach((spot, at) => spotted(`same ${index + 1}, ${at + 1}`, spot));
  });
  (visual.shapes ?? []).forEach((shape, index) => {
    const where = `shapes ${index + 1} "${shape.title}"`;
    spotted(`${where} name`, shape.name);
    many(`${where} before`, shape.before.length, VISUAL_LIMITS.fields);
    many(`${where} after`, shape.after.length, VISUAL_LIMITS.fields);
    if (
      shape.before.map((field) => field.label).join() ===
      shape.after.map((field) => field.label).join()
    )
      problems.push(`${where}: before and after are the same fields`);
    for (const field of [...shape.before, ...shape.after])
      is(`${where} field "${field.label}"`, field);
    said(`${where} old`, shape.old, VISUAL_LIMITS.words);
  });
  (visual.rules ?? []).forEach((rule, index) => {
    const where = `rules ${index + 1} "${rule.title}"`;
    spotted(`${where} action`, rule.action);
    said(`${where} before`, rule.before, VISUAL_LIMITS.words);
    said(`${where} now`, rule.now, VISUAL_LIMITS.words);
    if (rule.before.trim().toLowerCase() === rule.now.trim().toLowerCase())
      problems.push(`${where}: before and now say the same`);
  });
  (visual.runs ?? []).forEach((run, index) => {
    const where = `runs ${index + 1} "${run.title}"`;
    said(`${where} when`, run.when, VISUAL_LIMITS.label);
    spotted(`${where} does`, run.does);
    said(`${where} shows`, run.shows, VISUAL_LIMITS.words);
  });
  (visual.gone ?? []).forEach((gone, index) => {
    const where = `gone ${index + 1} "${gone.title}"`;
    spotted(`${where} was`, gone.was);
    said(`${where} instead`, gone.instead, VISUAL_LIMITS.words);
  });
  uses.forEach((use, index) => {
    const where = `use ${index + 1} "${use.title}"`;
    said(`${where} title`, use.title, VISUAL_LIMITS.title);
    said(`${where} where`, use.where, VISUAL_LIMITS.words);
    tied(where, use.decision);
    if (use.steps.length === 0) problems.push(`${where}: no steps`);
    many(`${where} steps`, use.steps.length, VISUAL_LIMITS.steps);
    use.steps.forEach((step, at) => {
      const which = `${where}, step ${at + 1}`;
      spotted(`${which} element`, step.element);
      spotted(`${which} action`, step.action);
      spotted(`${which} result`, step.result);
      // a thing a reader meets first is shown in its place, never named alone
      const shown =
        at > 0 &&
        step.element.label !== undefined &&
        step.element.label === use.steps[at - 1]?.result.label;
      if (!shown && step.element.example === undefined)
        problems.push(
          `${which} element: "${step.element.is}" alone does not say what is happening; show it in its place, with an example`,
        );
      for (const [slot, scene] of [
        ["element", step.element],
        ["result", step.result],
      ] as const) {
        if (scene.example === undefined) continue;
        const where = `${which} ${slot} example`;
        if (scene.example.title !== undefined)
          long(`${where} title`, scene.example.title, VISUAL_LIMITS.label);
        if (scene.example.rows.length === 0) problems.push(`${where}: no rows`);
        many(`${where} rows`, scene.example.rows.length, VISUAL_LIMITS.rows);
        for (const row of scene.example.rows) {
          long(`${where} row`, row.text, VISUAL_LIMITS.label);
          if (row.tag !== undefined) long(`${where} tag`, row.tag, VISUAL_LIMITS.tag);
        }
        if (scene.example.rows.filter((row) => row.here === true).length > 1)
          problems.push(`${where}: more than one row marked 'here'`);
      }
      if (step.result.is.trim().toLowerCase() === step.element.is.trim().toLowerCase())
        problems.push(
          `${which}: its result "${step.result.is}" is its element; a step changes what is on screen`,
        );
      const before = use.steps[at - 1];
      if (
        before &&
        before.element.is === step.element.is &&
        before.action.is === step.action.is &&
        before.action.label === step.action.label
      )
        problems.push(`${which}: the same as step ${at}`);
    });
    many(`${where} fails`, use.fails?.length ?? 0, VISUAL_LIMITS.fails);
    for (const fail of use.fails ?? []) {
      const which = `${where}, fails "${fail.when}"`;
      if (!Number.isInteger(fail.on) || fail.on < 1 || fail.on > use.steps.length)
        problems.push(`${which}: on step ${fail.on}, which is not one of its ${use.steps.length}`);
      said(`${which} when`, fail.when, VISUAL_LIMITS.label);
      said(`${which} shows`, fail.shows, VISUAL_LIMITS.label);
      if (fail.at.trim().length === 0) problems.push(`${which}: no 'at', the file that handles it`);
    }
  });
  calls.forEach((call, index) => {
    const where = `call ${index + 1} "${call.name.label ?? call.name.is}"`;
    spotted(`${where} name`, call.name);
    // what it is and who uses it for what, so a reader knows the card
    if (call.kind === undefined)
      problems.push(`${where}: no 'kind': "tool" (an AI calls it), "endpoint" or "command"`);
    if (!call.says?.trim())
      problems.push(
        `${where}: no 'says', one sentence on who uses it and for what: "An AI files a review with this."`,
      );
    else said(`${where} says`, call.says, VISUAL_LIMITS.say);
    tied(where, call.decision);
    const items = callItems(call);
    if (typeof call.gives === "string")
      problems.push(`${where}: 'gives' is a list, each {what, change}`);
    if (call.refuses.some((refusal) => typeof refusal === "string"))
      problems.push(`${where}: each of 'refuses' is {what, change}`);
    many(`${where} takes`, call.takes.length, VISUAL_LIMITS.takes);
    many(`${where} refuses`, call.refuses.length, VISUAL_LIMITS.refuses);
    for (const take of call.takes)
      said(`${where}, takes "${take.name}"`, take.what, VISUAL_LIMITS.words);
    for (const give of items.gives) said(`${where} gives`, give.what, VISUAL_LIMITS.words);
    for (const refusal of items.refuses)
      said(`${where} refuses`, refusal.what, VISUAL_LIMITS.words);
    // what changed, marked as a record's fields are: a card that marks nothing says nothing new
    const marked = [...call.takes, ...items.gives, ...items.refuses];
    if (call.added !== true && marked.some((item) => item.change === undefined))
      problems.push(
        `${where}: mark each of takes, gives and refuses 'change': "added", "removed" or "unchanged" (or 'added: true' when the whole ${call.kind ?? "call"} is new)`,
      );
    if (
      call.added !== true &&
      !marked.some((item) => item.change === "added" || item.change === "removed")
    )
      problems.push(`${where}: marks nothing added or removed: say what the change did to it`);
    if (marked.filter((item) => item.change === "unchanged").length > 2)
      problems.push(
        `${where}: more than 2 unchanged: keep the 2 a reader needs to place it, leave the rest out`,
      );
  });
  return problems;
};

/** Every part of a Visual, whatever its kind: where it is, its title, its
 *  decision. */
export const visualParts = (visual: VisualBlocks) => [
  ...(visual.uses ?? []).map((part, index) => ({
    kind: "uses" as const,
    where: `use ${index + 1} "${part.title}"`,
    title: part.title,
    decision: part.decision,
  })),
  ...(visual.calls ?? []).map((part, index) => ({
    kind: "calls" as const,
    where: `call ${index + 1} "${part.name.label ?? part.name.is}"`,
    title: part.name.label ?? part.name.is,
    decision: part.decision,
  })),
  ...(["same", "shapes", "rules", "runs", "gone"] as const).flatMap((kind) =>
    (visual[kind] ?? []).map((part, index) => ({
      kind,
      where: `${kind} ${index + 1} "${part.title}"`,
      title: part.title,
      decision: part.decision,
    })),
  ),
];

/** Every spot whose file must hold it: where it is in the Visual, its
 *  label (to be found in the file; none, and the file must only be there),
 *  the file, and whether it was there before (on the base) or is there now
 *  (on the branch). For a record that changes shape, each field is a spot
 *  in the record's file. */
export const visualSpots = (
  visual: VisualBlocks,
): ReadonlyArray<{
  readonly where: string;
  readonly label: string | undefined;
  readonly at: string;
  readonly on: "branch" | "base";
}> => [
  ...(visual.uses ?? []).flatMap((use, index) =>
    use.steps.flatMap((step, at) =>
      (["element", "action", "result"] as const).map((slot) => ({
        where: `use ${index + 1} "${use.title}", step ${at + 1} ${slot}`,
        label: step[slot].label,
        at: step[slot].at,
        on: "branch" as const,
      })),
    ),
  ),
  ...(visual.calls ?? []).map((call, index) => ({
    where: `call ${index + 1} name`,
    label: call.name.label,
    at: call.name.at,
    on: "branch" as const,
  })),
  ...(visual.same ?? []).flatMap((same, index) =>
    same.same.map((spot, at) => ({
      where: `same ${index + 1}, ${at + 1}`,
      label: spot.label,
      at: spot.at,
      on: "branch" as const,
    })),
  ),
  ...(visual.shapes ?? []).flatMap((shape, index) => [
    {
      where: `shapes ${index + 1} name`,
      label: shape.name.label,
      at: shape.name.at,
      on: "branch" as const,
    },
    ...shape.before.map((field) => ({
      where: `shapes ${index + 1} before`,
      label: field.label,
      at: shape.name.at,
      on: "base" as const,
    })),
    ...shape.after.map((field) => ({
      where: `shapes ${index + 1} after`,
      label: field.label,
      at: shape.name.at,
      on: "branch" as const,
    })),
  ]),
  ...(visual.rules ?? []).map((rule, index) => ({
    where: `rules ${index + 1} action`,
    label: rule.action.label,
    at: rule.action.at,
    on: "branch" as const,
  })),
  ...(visual.runs ?? []).map((run, index) => ({
    where: `runs ${index + 1} does`,
    label: run.does.label,
    at: run.does.at,
    on: "branch" as const,
  })),
  ...(visual.gone ?? []).map((gone, index) => ({
    where: `gone ${index + 1} was`,
    label: gone.was.label,
    at: gone.was.at,
    on: "base" as const,
  })),
];

/** A place read as words: where, its title, its rows. */
const scene = (place: VisualPlace) =>
  ` (${[place.where, place.title, ...place.rows.map((row) => [row.text, row.tag].filter(Boolean).join(", "))].filter(Boolean).join("; ")})`;
const end = (text: string) => text.trim().replace(/[.!]+$/, "");

/** An example read as words: its title, then each row. */
const sample = (example: VisualExample | undefined) =>
  example
    ? ` (for example: ${[example.title, ...example.rows.map((row) => [row.text, row.tag].filter(Boolean).join(", "))].filter(Boolean).join("; ")})`
    : "";

/** A thing as a reader meets it: what it is, then its label. */
const thing = (spot: { readonly is: string; readonly label?: string }) =>
  spot.label ? `${spot.is} ("${spot.label}")` : spot.is;
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** An action as a reader names it: its label, then what it is. */
const act = (spot: { readonly is: string; readonly label?: string }) =>
  spot.label ? `"${spot.label}" (${lower(spot.is)})` : lower(spot.is);

/** The Visual read back as plain sentences, from its slots alone: what a
 *  reader with no other context takes from it. */
export const visualReadBack = (whole: ReviewVisual): string => {
  const { context, problem, solution: visual } = whole;
  const marked = [
    ...(problem.fails ?? []).map((row) => `"${context.place.rows[row - 1]?.text ?? "?"}" fails`),
    ...(problem.missing ?? []).map((text) => `"${text}" is missing`),
  ];
  const changed = (kind: "added" | "removed") =>
    visual.place.rows.filter((row) => row.change === kind).map((row) => `"${row.text}"`);
  return [
    `Before: ${end(context.says)}${scene(context.place)}.`,
    `The problem: ${end(problem.says)}${marked.length > 0 ? ` (${marked.join("; ")})` : problem.new === true ? " (nothing was wrong: this is new)" : ""}, from ${problem.from === "goal" ? "the task's goal" : `decision ${problem.from}`}.`,
    `Now: ${end(visual.says)}${[
      changed("added").length > 0 ? `added ${changed("added").join(", ")}` : "",
      changed("removed").length > 0 ? `removed ${changed("removed").join(", ")}` : "",
    ]
      .filter(Boolean)
      .map((part) => `; ${part}`)
      .join("")}.`,
    ...(visual.uses ?? []).map((use) =>
      [
        `${use.title}. ${use.where}: ${use.steps.map((step) => `${act(step.action)} on ${lower(thing(step.element))}${sample(step.element.example)} leads to: ${lower(thing(step.result))}${sample(step.result.example)}`).join("; then ")}.`,
        ...(use.fails ?? []).map(
          (fail) =>
            `If ${lower(fail.when)} at ${act(use.steps[fail.on - 1]?.action ?? { is: "?" })}: ${lower(fail.shows)}.`,
        ),
      ].join(" "),
    ),
    ...(visual.calls ?? []).map(
      (call) =>
        `${call.kind ? `${VISUAL_CALL_KINDS[call.kind]}, ` : ""}${thing(call.name)}${call.added ? " (new)" : ""}: ${call.says ?? `${call.by ?? "someone"} calls it`}${call.takes.length > 0 ? ` It takes ${call.takes.map((take) => `${take.what}${take.change && take.change !== "unchanged" ? ` (${take.change})` : ""}`).join(", ")}.` : ""} It gives ${callItems(
          call,
        )
          .gives.map(
            (give) =>
              `${give.what}${give.change && give.change !== "unchanged" ? ` (${give.change})` : ""}`,
          )
          .join(", ")}.${
          call.refuses.length > 0
            ? ` It refuses ${callItems(call)
                .refuses.map(
                  (refusal) =>
                    `${refusal.what}${refusal.change && refusal.change !== "unchanged" ? ` (${refusal.change})` : ""}`,
                )
                .join("; ")}.`
            : ""
        }`,
    ),
    ...(visual.same ?? []).map(
      (same) => `${same.title}: these stay as they were: ${same.same.map(thing).join(", ")}.`,
    ),
    ...(visual.shapes ?? []).map(
      (shape) =>
        `${shape.title}: ${lower(thing(shape.name))} held ${shape.before.map((field) => lower(field.is)).join(", ") || "nothing"}; now ${shape.after.map((field) => lower(field.is)).join(", ") || "nothing"}. What was stored before: ${shape.old}.`,
    ),
    ...(visual.rules ?? []).map(
      (rule) =>
        `${rule.title}: ${lower(thing(rule.action))} — before, ${rule.before}; now, ${rule.now}.`,
    ),
    ...(visual.runs ?? []).map(
      (run) =>
        `${run.title}: ${run.when}, ${lower(thing(run.does))} runs by itself; a person notices ${run.shows}.`,
    ),
    ...(visual.gone ?? []).map(
      (gone) => `${gone.title}: ${lower(thing(gone.was))} is gone; instead, ${gone.instead}.`,
    ),
    ...(visual.missing ?? []).map(
      (miss) =>
        `Not shown: ${miss.part}, because ${miss.why}. It needs a block "${miss.block.name}" that shows ${miss.block.shows}, with ${miss.block.slots.join(", ")}.`,
    ),
  ].join("\n");
};
