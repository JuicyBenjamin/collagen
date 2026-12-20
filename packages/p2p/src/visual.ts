import { Schema } from "effect";

// What a change does, for a reader who never opens the code: the answers to
// a few questions collagen asks, in fixed slots, nothing else.
//   Who, in what situation, can now do what?  -> who, when, does: one sentence
//   How, step by step?  -> uses: each step an ELEMENT, an ACTION on it, its RESULT,
//     each shown in its place by an EXAMPLE: sample content as it looks
//   What can go wrong, and what do they see then?  -> each use's fails
//   Who calls what, with what, and what comes back?  -> calls (a tool, an API)
//   Nothing a person does changed?  -> same: what stays the same
//   Does a record change shape?  -> shapes: its fields before and after
//   Who may do what, before and now?  -> rules
//   Does something happen by itself?  -> runs: when, what, what they notice
//   Is something gone?  -> gone: what was there, and what instead
// Every thing in a slot says what it is in plain words ("Button", "An
// option the author did not take"), and its label as the code has it where
// it has one: a label out of its screen means nothing to a reviewer. Every
// label is a string that is in the code (its
// `at` file on the review's branch, or on its base for what was there
// before); collagen checks it there and refuses the Visual when it is not.
// Each kind of part is a block, and these are the first blocks: more will
// come from what they miss. The page draws each slot as its block's shape.
// What no slot holds goes in a part's `note`, the author's words,
// unchecked. A part of the change no block holds goes in `missing`: what
// part, why no block holds it, and the block it would need, which its
// author's agent offers to file as an issue on collagen's repository.
// "No block fits" is a right answer; a block filled to fit is not.

/** How short a Visual stays. */
export const VISUAL_LIMITS = {
  does: 100,
  uses: 3,
  calls: 3,
  kinds: 3,
  same: 4,
  fields: 10,
  notes: 3,
  note: 140,
  missing: 3,
  why: 140,
  slots: 6,
  title: 40,
  label: 40,
  is: 8,
  who: 6,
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
  note: Schema.optional(Schema.String),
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
  note: Schema.optional(Schema.String),
  takes: Schema.Array(Schema.Struct({ name: Schema.String, what: Schema.String })),
  gives: Schema.String,
  refuses: Schema.Array(Schema.String),
});
export type VisualCall = typeof VisualCall.Type;

/** Nothing a person does changed: what looks and works as before. */
export const VisualSame = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  note: Schema.optional(Schema.String),
  same: Schema.Array(VisualSpot),
});
export type VisualSame = typeof VisualSame.Type;

/** A record that changes shape: its name as the code has it, its fields
 *  before (on the base) and after (on the branch), and what happens to
 *  what was stored before. */
export const VisualShape = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  note: Schema.optional(Schema.String),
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
  note: Schema.optional(Schema.String),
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
  note: Schema.optional(Schema.String),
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
  note: Schema.optional(Schema.String),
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

/** A review's Visual. */
export const ReviewVisual = Schema.Struct({
  /** who acts: "A reviewer" */
  who: Schema.String,
  /** their situation, as a clause: "who thinks the author chose wrong at a fork" */
  when: Schema.String,
  /** what they can now do: "says which option was better" */
  does: Schema.String,
  uses: Schema.optional(Schema.Array(VisualUse)),
  calls: Schema.optional(Schema.Array(VisualCall)),
  same: Schema.optional(Schema.Array(VisualSame)),
  shapes: Schema.optional(Schema.Array(VisualShape)),
  rules: Schema.optional(Schema.Array(VisualRule)),
  runs: Schema.optional(Schema.Array(VisualRun)),
  gone: Schema.optional(Schema.Array(VisualGone)),
  missing: Schema.optional(Schema.Array(VisualMissing)),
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
// a sentence about a thing, not what someone does: "The list…", "It…"
const NOT_A_VERB = new Set([
  "a",
  "an",
  "the",
  "this",
  "that",
  "these",
  "those",
  "it",
  "its",
  "there",
  "now",
]);
// an actor a reader cannot picture, or the reader themself
const NO_ONE = new Set([
  "you",
  "we",
  "i",
  "they",
  "it",
  "someone",
  "anyone",
  "somebody",
  "people",
  "users",
  "one",
]);
// how a situation clause starts
const CLAUSE = new Set([
  "who",
  "that",
  "when",
  "whose",
  "if",
  "after",
  "once",
  "while",
  "before",
  "whenever",
]);
// how a drawing is made, never what a change does; and ids a reader cannot read
const INTERNAL =
  /\b(screens?|flows?|moments?|nodes?|elements?|states?|pictures?|diagrams?|notation|slots?|panels?)\b|\b[dfu]\d+\b/i;

/** Everything wrong with a Visual that its words alone show, said for the
 *  agent that wrote it, slot by slot. `decisions`: the review's decision
 *  and fork ids. Whether each spot is in the code is checked apart, where
 *  the code is (see `visualSpots`). None, and it is drawn. */
export const visualProblems = (
  visual: ReviewVisual,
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
  // one sentence: who, in what situation, does what
  said("who", visual.who, VISUAL_LIMITS.label);
  const actor = visual.who.trim().toLowerCase().split(/\s+/);
  if (actor.length > VISUAL_LIMITS.who)
    problems.push(`who: ${actor.length} words, at most ${VISUAL_LIMITS.who}`);
  if (actor.some((word) => NO_ONE.has(word)))
    problems.push(
      `who: "${visual.who}" names no one a reader can picture; name who acts ("A reviewer", "The ticket's owner")`,
    );
  said("when", visual.when, VISUAL_LIMITS.words);
  const clause = visual.when.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (!CLAUSE.has(clause))
    problems.push(
      `when: starts with "${clause}"; say their situation and purpose as a clause ("who thinks the author chose wrong at a fork")`,
    );
  said("does", visual.does, VISUAL_LIMITS.does);
  const first = visual.does.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (NOT_A_VERB.has(first))
    problems.push(
      `does: starts with "${first}"; say what they do ("says which option was better")`,
    );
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
    filled(`call "${named}" gives`, named, call.gives);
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
  const notes = parts.filter((part) => part.note !== undefined);
  many("notes", notes.length, VISUAL_LIMITS.notes);
  for (const part of notes) long(`${part.where} note`, part.note!, VISUAL_LIMITS.note);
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
    said(`${where} by`, call.by, VISUAL_LIMITS.label);
    tied(where, call.decision);
    many(`${where} takes`, call.takes.length, VISUAL_LIMITS.takes);
    many(`${where} refuses`, call.refuses.length, VISUAL_LIMITS.refuses);
    for (const take of call.takes)
      said(`${where}, takes "${take.name}"`, take.what, VISUAL_LIMITS.words);
    said(`${where} gives`, call.gives, VISUAL_LIMITS.words);
    for (const refusal of call.refuses) said(`${where} refuses`, refusal, VISUAL_LIMITS.words);
  });
  return problems;
};

/** Every part of a Visual, whatever its kind: where it is, its title, its
 *  decision and its note. */
export const visualParts = (visual: ReviewVisual) => [
  ...(visual.uses ?? []).map((part, index) => ({
    kind: "uses" as const,
    where: `use ${index + 1} "${part.title}"`,
    title: part.title,
    decision: part.decision,
    note: part.note,
  })),
  ...(visual.calls ?? []).map((part, index) => ({
    kind: "calls" as const,
    where: `call ${index + 1} "${part.name.label ?? part.name.is}"`,
    title: part.name.label ?? part.name.is,
    decision: part.decision,
    note: part.note,
  })),
  ...(["same", "shapes", "rules", "runs", "gone"] as const).flatMap((kind) =>
    (visual[kind] ?? []).map((part, index) => ({
      kind,
      where: `${kind} ${index + 1} "${part.title}"`,
      title: part.title,
      decision: part.decision,
      note: part.note,
    })),
  ),
];

/** Every spot whose file must hold it: where it is in the Visual, its
 *  label (to be found in the file; none, and the file must only be there),
 *  the file, and whether it was there before (on the base) or is there now
 *  (on the branch). For a record that changes shape, each field is a spot
 *  in the record's file. */
export const visualSpots = (
  visual: ReviewVisual,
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

/** Who, in what situation, can now do what, as one sentence. */
export const visualSentence = (visual: Pick<ReviewVisual, "who" | "when" | "does">): string =>
  `${visual.who.trim()} ${visual.when.trim()} ${visual.does.trim().replace(/[.!]+$/, "")}.`;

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
export const visualReadBack = (visual: ReviewVisual): string =>
  [
    `${visualSentence(visual)}`,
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
        `${call.by} calls ${lower(thing(call.name))}${call.takes.length > 0 ? ` with ${call.takes.map((take) => take.name).join(", ")}` : ""} and gets ${call.gives}${call.refuses.length > 0 ? `; refused: ${call.refuses.join("; ")}` : ""}.`,
    ),
    ...(visual.same ?? []).map(
      (same) => `${same.title}: these stay as they were: ${same.same.map(thing).join(", ")}.`,
    ),
    ...(visual.shapes ?? []).map(
      (shape) =>
        `${shape.title}: ${lower(thing(shape.name))} held ${shape.before.map((field) => lower(thing(field))).join(", ") || "nothing"}; now ${shape.after.map((field) => lower(thing(field))).join(", ") || "nothing"}. What was stored before: ${shape.old}.`,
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
    ...visualParts(visual).flatMap((part) =>
      part.note ? [`The author notes on ${part.title}: ${part.note}`] : [],
    ),
    ...(visual.missing ?? []).map(
      (miss) =>
        `Not shown: ${miss.part}, because ${miss.why}. It needs a block "${miss.block.name}" that shows ${miss.block.shows}, with ${miss.block.slots.join(", ")}.`,
    ),
  ].join("\n");
