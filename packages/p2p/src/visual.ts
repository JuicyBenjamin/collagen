import { Schema } from "effect";

// What a change does, for a reader who never had the conversation behind
// it: three pictures of one scene, in order, each with one sentence.
//   CONTEXT: where this is and how it was, an example with sample content
//   PROBLEM: what was wrong or missing there, marked on that same example,
//     taken from what the task states (its goal, or a decision), never made up
//   SOLUTION: the same scene now, what was added or removed marked, and how
//     it works drawn by BLOCKS:
//       flows: someone doing it step by step, each step an ELEMENT, an
//         ACTION on it, its RESULT, each shown by an EXAMPLE; and its failures
//       interfaces: a tool, API endpoint or command: its input, output, errors
//       unchanged: what stays as it was
//       dataModels: a record's fields before and after
//       permissions: who may do what, before and after
//       automations: what happens by itself: its trigger, its handler, its result
//       removals: what was removed, and its replacement
// Then the reader agrees or disagrees with the approach.
// Every thing in a block says what it is in plain words (its description),
// and its label as the code has it where it has one; collagen checks each
// label in its `file` (on the review's branch, or its base for what was
// there before) and refuses the Visual when it is not there. These are the
// first blocks: a part of the change no block fits goes in `unsupported`,
// with the block it would need, which its author's agent offers to file as
// an issue on collagen's repository. "No block fits" is a right answer; a
// block filled to fit is not.

/** How short a Visual stays. */
export const VISUAL_LIMITS = {
  description: 100,
  descriptionWords: 8,
  summary: 140,
  title: 40,
  label: 40,
  badge: 20,
  words: 60,
  reason: 140,
  flows: 3,
  interfaces: 3,
  blocksPerKind: 3,
  steps: 4,
  failures: 3,
  missingItems: 3,
  pictureItems: 6,
  exampleItems: 4,
  unchangedItems: 4,
  fields: 10,
  input: 8,
  errors: 5,
  unsupported: 3,
  blockFields: 6,
} as const;

/** A thing in the code: what it is, in a few plain words ("Button", "The
 *  comment is added to the review"), its label as the code has it where it
 *  has one, and the file that has it. */
export const VisualReference = Schema.Struct({
  description: Schema.String,
  label: Schema.optional(Schema.String),
  file: Schema.String,
});
export type VisualReference = typeof VisualReference.Type;

/** Sample content as it looks on screen, made up, never checked in the
 *  code: a title, and its items, each with a badge beside it ("Taken"), and
 *  `highlighted`: the item the step's action sits on, or, on a result, the
 *  item that is new. */
export const VisualExample = Schema.Struct({
  title: Schema.optional(Schema.String),
  items: Schema.Array(
    Schema.Struct({
      text: Schema.String,
      badge: Schema.optional(Schema.String),
      highlighted: Schema.optional(Schema.Boolean),
    }),
  ),
});
export type VisualExample = typeof VisualExample.Type;

/** An element or a result: the thing, and an example of it. */
export const VisualScene = Schema.Struct({
  ...VisualReference.fields,
  example: Schema.optional(VisualExample),
});
export type VisualScene = typeof VisualScene.Type;

/** One step: an element on screen, the one action on it, and its result:
 *  what is on screen afterwards that was not. */
export const VisualStep = Schema.Struct({
  element: VisualScene,
  action: VisualReference,
  result: VisualScene,
});
export type VisualStep = typeof VisualStep.Type;

/** A failure: at which step's action (1 is the first), its cause (a few
 *  words), the result a person sees then, and the file that handles it. */
export const VisualFailure = Schema.Struct({
  step: Schema.Number,
  cause: Schema.String,
  result: Schema.String,
  file: Schema.String,
});
export type VisualFailure = typeof VisualFailure.Type;

/** A record's field: what it holds, in plain words, and its name in the code. */
export const VisualField = Schema.Struct({ description: Schema.String, label: Schema.String });
export type VisualField = typeof VisualField.Type;

/** A user flow: one thing someone can do, its location in the product,
 *  step by step, and its failures. */
export const VisualFlow = Schema.Struct({
  title: Schema.String,
  location: Schema.String,
  decision: Schema.optional(Schema.String),
  steps: Schema.Array(VisualStep),
  failures: Schema.optional(Schema.Array(VisualFailure)),
});
export type VisualFlow = typeof VisualFlow.Type;

/** What an interface is, as its card names it: a tool an AI calls (MCP),
 *  an API endpoint a program calls, a command a person types. */
export const VISUAL_INTERFACE_KINDS = {
  tool: "Tool for AIs",
  endpoint: "API endpoint",
  command: "Command",
} as const;
export type VisualInterfaceKind = keyof typeof VISUAL_INTERFACE_KINDS;

/** What the change did to one item of an interface's input, output or errors. */
export const VisualChange = Schema.Literals(["added", "removed", "unchanged"]);

/** One item of an interface's output or errors, and what the change did to it. */
export const VisualInterfaceItem = Schema.Struct({
  description: Schema.String,
  change: Schema.optional(VisualChange),
});
export type VisualInterfaceItem = typeof VisualInterfaceItem.Type;

/** A tool, API endpoint or command as its caller meets it: its kind, its
 *  name as the code has it, a summary of who uses it and for what, and its
 *  input, output and errors, each marked with what the change did to it;
 *  `added`: the whole interface is new. */
export const VisualInterface = Schema.Struct({
  name: VisualReference,
  kind: Schema.Literals(["tool", "endpoint", "command"]),
  summary: Schema.String,
  added: Schema.optional(Schema.Boolean),
  decision: Schema.optional(Schema.String),
  input: Schema.Array(
    Schema.Struct({
      name: Schema.String,
      description: Schema.String,
      change: Schema.optional(VisualChange),
    }),
  ),
  output: Schema.Array(VisualInterfaceItem),
  errors: Schema.Array(VisualInterfaceItem),
});
export type VisualInterface = typeof VisualInterface.Type;

/** Nothing a person does changed: the items that look and work as before. */
export const VisualUnchanged = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  items: Schema.Array(VisualReference),
});
export type VisualUnchanged = typeof VisualUnchanged.Type;

/** A data model that changes: its name as the code has it, its fields
 *  before (on the base) and after (on the branch), and what happens to
 *  the existing data. */
export const VisualDataModel = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  name: VisualReference,
  before: Schema.Array(VisualField),
  after: Schema.Array(VisualField),
  existingData: Schema.String,
});
export type VisualDataModel = typeof VisualDataModel.Type;

/** A permission: the action as the code has it, who could before, who can
 *  after. */
export const VisualPermission = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  action: VisualReference,
  before: Schema.String,
  after: Schema.String,
});
export type VisualPermission = typeof VisualPermission.Type;

/** An automation: what happens by itself: its trigger, its handler (as the
 *  code has it), and the result a person notices. */
export const VisualAutomation = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  trigger: Schema.String,
  handler: VisualReference,
  result: Schema.String,
});
export type VisualAutomation = typeof VisualAutomation.Type;

/** A removal: what was removed (as the base's code has it) and its
 *  replacement, what a person does now. */
export const VisualRemoval = Schema.Struct({
  title: Schema.String,
  decision: Schema.optional(Schema.String),
  removed: VisualReference,
  replacement: Schema.String,
});
export type VisualRemoval = typeof VisualRemoval.Type;

/** A part of the change no block fits: the item, the reason none fits,
 *  and the block it would need: its name, its description, its fields. */
export const VisualUnsupported = Schema.Struct({
  item: Schema.String,
  reason: Schema.String,
  block: Schema.Struct({
    name: Schema.String,
    description: Schema.String,
    fields: Schema.Array(Schema.String),
  }),
});
export type VisualUnsupported = typeof VisualUnsupported.Type;

/** How a Visual draws the change: its blocks. */
export const VisualBlocks = Schema.Struct({
  flows: Schema.optional(Schema.Array(VisualFlow)),
  interfaces: Schema.optional(Schema.Array(VisualInterface)),
  unchanged: Schema.optional(Schema.Array(VisualUnchanged)),
  dataModels: Schema.optional(Schema.Array(VisualDataModel)),
  permissions: Schema.optional(Schema.Array(VisualPermission)),
  automations: Schema.optional(Schema.Array(VisualAutomation)),
  removals: Schema.optional(Schema.Array(VisualRemoval)),
  unsupported: Schema.optional(Schema.Array(VisualUnsupported)),
});
export type VisualBlocks = typeof VisualBlocks.Type;

/** A context's or solution's example: its location in the product ("A
 *  review's page"), a title, and its items, each with a badge beside it.
 *  On the solution, an item added or removed by the change is marked. */
export const VisualPicture = Schema.Struct({
  location: Schema.String,
  title: Schema.optional(Schema.String),
  items: Schema.Array(
    Schema.Struct({
      text: Schema.String,
      badge: Schema.optional(Schema.String),
      change: Schema.optional(Schema.Literals(["added", "removed"])),
    }),
  ),
});
export type VisualPicture = typeof VisualPicture.Type;

/** A review's Visual: context, problem, solution. */
export const ReviewVisual = Schema.Struct({
  /** where this is and how it was: a summary, and an example as it was */
  context: Schema.Struct({ summary: Schema.String, example: VisualPicture }),
  /** what was wrong or missing there: a summary, its source ("goal", or a
   *  decision's id), and its marks on the context's example: the failing
   *  items (1 is the first) and the missing items. `newFeature`: nothing was
   *  wrong, this is new, and the summary says what need it serves. */
  problem: Schema.Struct({
    summary: Schema.String,
    source: Schema.String,
    failingItems: Schema.optional(Schema.Array(Schema.Number)),
    missingItems: Schema.optional(Schema.Array(Schema.String)),
    newFeature: Schema.optional(Schema.Boolean),
  }),
  /** the change: a summary, the example now, and how it works */
  solution: Schema.Struct({
    summary: Schema.String,
    example: VisualPicture,
    ...VisualBlocks.fields,
  }),
});
export type ReviewVisual = typeof ReviewVisual.Type;

// what a field is padded with when no block fits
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
 *  agent that wrote it, field by field. `decisions`: the review's decision
 *  and fork ids. Whether each reference is in the code is checked apart,
 *  where the code is (see `visualReferences`). None, and it is drawn. */
export const visualProblems = (
  whole: ReviewVisual,
  decisions: ReadonlySet<string>,
): ReadonlyArray<string> => {
  const problems: Array<string> = [];
  const long = (path: string, text: string, most: number) => {
    if (text.trim().length === 0) problems.push(`${path}: empty`);
    if (text.length > most) problems.push(`${path}: ${text.length} characters, at most ${most}`);
  };
  const many = (path: string, count: number, most: number) => {
    if (count > most) problems.push(`${path}: ${count}, at most ${most}`);
  };
  // free words: what a reader reads, never how it is drawn
  const said = (path: string, text: string, most: number) => {
    long(path, text, most);
    const internal = INTERNAL.exec(text);
    if (internal)
      problems.push(
        `${path}: "${internal[0]}" says how it is drawn or names an id; say what a person does or sees`,
      );
  };
  const tied = (path: string, decision: string | undefined) => {
    if (decision !== undefined && !decisions.has(decision))
      problems.push(`${path}: decision "${decision}" is not on the review`);
  };
  // what a thing is: a few plain words, never its label again
  const described = (
    path: string,
    given: { readonly description: string; readonly label?: string },
  ) => {
    said(`${path} description`, given.description, VISUAL_LIMITS.description);
    const words = given.description.trim().split(/\s+/).length;
    if (words > VISUAL_LIMITS.descriptionWords)
      problems.push(
        `${path} description: ${words} words, at most ${VISUAL_LIMITS.descriptionWords}`,
      );
    if (
      given.label !== undefined &&
      given.description.trim().toLowerCase() === given.label.trim().toLowerCase()
    )
      problems.push(
        `${path} description: "${given.description}" is its label again; say what it is ("Button", "Text field", "An option the author did not take")`,
      );
  };
  const referenced = (path: string, given: VisualReference) => {
    described(path, given);
    if (given.label !== undefined) long(`${path} label`, given.label, VISUAL_LIMITS.label);
    if (given.file.trim().length === 0) problems.push(`${path}: no 'file', the file that has it`);
  };
  // one sentence each: what a reader reads before any picture
  const sentence = (path: string, text: string) => {
    said(path, text, VISUAL_LIMITS.summary);
    if (/[.!?]\s+\S/.test(text.trim())) problems.push(`${path}: one sentence, not more`);
  };
  const pictured = (path: string, example: VisualPicture) => {
    said(`${path} location`, example.location, VISUAL_LIMITS.label);
    if (example.title !== undefined) long(`${path} title`, example.title, VISUAL_LIMITS.label);
    if (example.items.length === 0)
      problems.push(`${path}: no items; show the example with sample content`);
    many(`${path} items`, example.items.length, VISUAL_LIMITS.pictureItems);
    for (const item of example.items) {
      long(`${path} item`, item.text, VISUAL_LIMITS.label);
      if (item.badge !== undefined) long(`${path} badge`, item.badge, VISUAL_LIMITS.badge);
    }
  };
  const { context, problem, solution } = whole;
  sentence("context summary", context.summary);
  pictured("context example", context.example);
  if (context.example.items.some((item) => item.change !== undefined))
    problems.push(
      "context example: an item marked added or removed; the context is how it was, before the change",
    );
  sentence("problem summary", problem.summary);
  if (problem.source !== "goal" && !decisions.has(problem.source))
    problems.push(
      `problem source: "${problem.source}" is neither "goal" nor a decision on the review; say only a problem the task states`,
    );
  const failing = problem.failingItems ?? [];
  const lacking = problem.missingItems ?? [];
  for (const item of failing)
    if (!Number.isInteger(item) || item < 1 || item > context.example.items.length)
      problems.push(
        `problem failingItems: item ${item} is not one of the context's ${context.example.items.length}`,
      );
  many("problem missingItems", lacking.length, VISUAL_LIMITS.missingItems);
  for (const text of lacking) long("problem missingItems", text, VISUAL_LIMITS.label);
  if (problem.newFeature !== true && failing.length === 0 && lacking.length === 0)
    problems.push(
      "problem: mark it on the context: its 'failingItems' or 'missingItems'; for a new feature with nothing wrong before, 'newFeature': true and the need it serves",
    );
  sentence("solution summary", solution.summary);
  pictured("solution example", solution.example);
  if (!solution.example.items.some((item) => item.change !== undefined))
    problems.push("solution example: mark what the change added or removed");
  const visual = solution;
  const flows = visual.flows ?? [];
  const interfaces = visual.interfaces ?? [];
  const parts = visualParts(visual);
  const unsupported = visual.unsupported ?? [];
  if (parts.length === 0 && unsupported.length === 0)
    problems.push(
      "nothing to draw: give a block (flows, interfaces, unchanged, dataModels, permissions, automations, removals), or 'unsupported': the item no block fits and the block it needs",
    );
  many("unsupported", unsupported.length, VISUAL_LIMITS.unsupported);
  unsupported.forEach((gap, index) => {
    const path = `unsupported ${index + 1}`;
    long(`${path} item`, gap.item, VISUAL_LIMITS.label);
    long(`${path} reason`, gap.reason, VISUAL_LIMITS.reason);
    long(`${path} block name`, gap.block.name, VISUAL_LIMITS.label);
    long(`${path} block description`, gap.block.description, VISUAL_LIMITS.description);
    if (gap.block.fields.length === 0)
      problems.push(`${path} block: name its fields, what an author fills in`);
    many(`${path} block fields`, gap.block.fields.length, VISUAL_LIMITS.blockFields);
    for (const field of gap.block.fields) long(`${path} block field`, field, VISUAL_LIMITS.label);
  });
  // a block filled to fit: a field padded, or saying the title again
  const filled = (path: string, title: string, text: string) => {
    const said = text
      .trim()
      .toLowerCase()
      .replace(/[.!]+$/, "");
    if (FILLER.has(said) || said === title.trim().toLowerCase())
      problems.push(
        `${path}: "${text}" looks forced — if no block fits this part, leave the block out and say so in 'unsupported'`,
      );
  };
  for (const flow of flows)
    for (const failure of flow.failures ?? []) {
      filled(`flow "${flow.title}", failures`, flow.title, failure.cause);
      filled(`flow "${flow.title}", failures`, flow.title, failure.result);
    }
  for (const contract of interfaces) {
    const named = contract.name.label ?? contract.name.description;
    for (const item of contract.output)
      filled(`interface "${named}" output`, named, item.description);
    for (const item of contract.input)
      filled(`interface "${named}" input`, named, item.description);
  }
  for (const model of visual.dataModels ?? [])
    filled(`dataModels "${model.title}" existingData`, model.title, model.existingData);
  for (const permission of visual.permissions ?? []) {
    filled(`permissions "${permission.title}" before`, permission.title, permission.before);
    filled(`permissions "${permission.title}" after`, permission.title, permission.after);
  }
  for (const automation of visual.automations ?? []) {
    filled(`automations "${automation.title}" trigger`, automation.title, automation.trigger);
    filled(`automations "${automation.title}" result`, automation.title, automation.result);
  }
  for (const removal of visual.removals ?? [])
    filled(`removals "${removal.title}" replacement`, removal.title, removal.replacement);
  many("flows", flows.length, VISUAL_LIMITS.flows);
  many("interfaces", interfaces.length, VISUAL_LIMITS.interfaces);
  for (const kind of ["unchanged", "dataModels", "permissions", "automations", "removals"] as const)
    many(kind, visual[kind]?.length ?? 0, VISUAL_LIMITS.blocksPerKind);
  for (const part of parts)
    if (part.kind !== "flows" && part.kind !== "interfaces") {
      said(`${part.path} title`, part.title, VISUAL_LIMITS.title);
      tied(part.path, part.decision);
    }
  (visual.unchanged ?? []).forEach((unchanged, index) => {
    if (unchanged.items.length === 0)
      problems.push(`unchanged ${index + 1}: name the items that stay as they were`);
    many(`unchanged ${index + 1}`, unchanged.items.length, VISUAL_LIMITS.unchangedItems);
    unchanged.items.forEach((item, at) => referenced(`unchanged ${index + 1}, ${at + 1}`, item));
  });
  (visual.dataModels ?? []).forEach((model, index) => {
    const path = `dataModels ${index + 1} "${model.title}"`;
    referenced(`${path} name`, model.name);
    many(`${path} before`, model.before.length, VISUAL_LIMITS.fields);
    many(`${path} after`, model.after.length, VISUAL_LIMITS.fields);
    if (
      model.before.map((field) => field.label).join() ===
      model.after.map((field) => field.label).join()
    )
      problems.push(`${path}: before and after are the same fields`);
    for (const field of [...model.before, ...model.after])
      described(`${path} field "${field.label}"`, field);
    said(`${path} existingData`, model.existingData, VISUAL_LIMITS.words);
  });
  (visual.permissions ?? []).forEach((permission, index) => {
    const path = `permissions ${index + 1} "${permission.title}"`;
    referenced(`${path} action`, permission.action);
    said(`${path} before`, permission.before, VISUAL_LIMITS.words);
    said(`${path} after`, permission.after, VISUAL_LIMITS.words);
    if (permission.before.trim().toLowerCase() === permission.after.trim().toLowerCase())
      problems.push(`${path}: before and after say the same`);
  });
  (visual.automations ?? []).forEach((automation, index) => {
    const path = `automations ${index + 1} "${automation.title}"`;
    said(`${path} trigger`, automation.trigger, VISUAL_LIMITS.label);
    referenced(`${path} handler`, automation.handler);
    said(`${path} result`, automation.result, VISUAL_LIMITS.words);
  });
  (visual.removals ?? []).forEach((removal, index) => {
    const path = `removals ${index + 1} "${removal.title}"`;
    referenced(`${path} removed`, removal.removed);
    said(`${path} replacement`, removal.replacement, VISUAL_LIMITS.words);
  });
  flows.forEach((flow, index) => {
    const path = `flow ${index + 1} "${flow.title}"`;
    said(`${path} title`, flow.title, VISUAL_LIMITS.title);
    said(`${path} location`, flow.location, VISUAL_LIMITS.words);
    tied(path, flow.decision);
    if (flow.steps.length === 0) problems.push(`${path}: no steps`);
    many(`${path} steps`, flow.steps.length, VISUAL_LIMITS.steps);
    flow.steps.forEach((step, at) => {
      const which = `${path}, step ${at + 1}`;
      referenced(`${which} element`, step.element);
      referenced(`${which} action`, step.action);
      referenced(`${which} result`, step.result);
      // a thing a reader meets first is shown by an example, never named alone
      const shown =
        at > 0 &&
        step.element.label !== undefined &&
        step.element.label === flow.steps[at - 1]?.result.label;
      if (!shown && step.element.example === undefined)
        problems.push(
          `${which} element: "${step.element.description}" alone does not say what is happening; show it with an example`,
        );
      for (const [field, scene] of [
        ["element", step.element],
        ["result", step.result],
      ] as const) {
        if (scene.example === undefined) continue;
        const where = `${which} ${field} example`;
        if (scene.example.title !== undefined)
          long(`${where} title`, scene.example.title, VISUAL_LIMITS.label);
        if (scene.example.items.length === 0) problems.push(`${where}: no items`);
        many(`${where} items`, scene.example.items.length, VISUAL_LIMITS.exampleItems);
        for (const item of scene.example.items) {
          long(`${where} item`, item.text, VISUAL_LIMITS.label);
          if (item.badge !== undefined) long(`${where} badge`, item.badge, VISUAL_LIMITS.badge);
        }
        if (scene.example.items.filter((item) => item.highlighted === true).length > 1)
          problems.push(`${where}: more than one item 'highlighted'`);
      }
      if (
        step.result.description.trim().toLowerCase() ===
        step.element.description.trim().toLowerCase()
      )
        problems.push(
          `${which}: its result "${step.result.description}" is its element; a step changes what is on screen`,
        );
      const before = flow.steps[at - 1];
      if (
        before &&
        before.element.description === step.element.description &&
        before.action.description === step.action.description &&
        before.action.label === step.action.label
      )
        problems.push(`${which}: the same as step ${at}`);
    });
    many(`${path} failures`, flow.failures?.length ?? 0, VISUAL_LIMITS.failures);
    for (const failure of flow.failures ?? []) {
      const which = `${path}, failure "${failure.cause}"`;
      if (!Number.isInteger(failure.step) || failure.step < 1 || failure.step > flow.steps.length)
        problems.push(
          `${which}: step ${failure.step}, which is not one of its ${flow.steps.length}`,
        );
      said(`${which} cause`, failure.cause, VISUAL_LIMITS.label);
      said(`${which} result`, failure.result, VISUAL_LIMITS.label);
      if (failure.file.trim().length === 0)
        problems.push(`${which}: no 'file', the file that handles it`);
    }
  });
  interfaces.forEach((contract, index) => {
    const path = `interface ${index + 1} "${contract.name.label ?? contract.name.description}"`;
    referenced(`${path} name`, contract.name);
    said(`${path} summary`, contract.summary, VISUAL_LIMITS.summary);
    tied(path, contract.decision);
    many(`${path} input`, contract.input.length, VISUAL_LIMITS.input);
    many(`${path} errors`, contract.errors.length, VISUAL_LIMITS.errors);
    for (const item of contract.input)
      said(`${path}, input "${item.name}"`, item.description, VISUAL_LIMITS.words);
    for (const item of contract.output)
      said(`${path} output`, item.description, VISUAL_LIMITS.words);
    for (const item of contract.errors)
      said(`${path} errors`, item.description, VISUAL_LIMITS.words);
    // what changed, marked as a data model's fields are: a card that marks nothing says nothing new
    const marked = [...contract.input, ...contract.output, ...contract.errors];
    if (contract.added !== true && marked.some((item) => item.change === undefined))
      problems.push(
        `${path}: mark each item of input, output and errors with 'change': "added", "removed" or "unchanged" (or 'added: true' when the whole ${contract.kind} is new)`,
      );
    if (
      contract.added !== true &&
      !marked.some((item) => item.change === "added" || item.change === "removed")
    )
      problems.push(`${path}: marks nothing added or removed: say what the change did to it`);
    if (marked.filter((item) => item.change === "unchanged").length > 2)
      problems.push(
        `${path}: more than 2 unchanged: keep the 2 a reader needs to place it, leave the rest out`,
      );
  });
  return problems;
};

/** Every part of a Visual, whatever its kind: its path in the Visual, its
 *  title, its decision. */
export const visualParts = (visual: VisualBlocks) => [
  ...(visual.flows ?? []).map((part, index) => ({
    kind: "flows" as const,
    path: `flow ${index + 1} "${part.title}"`,
    title: part.title,
    decision: part.decision,
  })),
  ...(visual.interfaces ?? []).map((part, index) => ({
    kind: "interfaces" as const,
    path: `interface ${index + 1} "${part.name.label ?? part.name.description}"`,
    title: part.name.label ?? part.name.description,
    decision: part.decision,
  })),
  ...(["unchanged", "dataModels", "permissions", "automations", "removals"] as const).flatMap(
    (kind) =>
      (visual[kind] ?? []).map((part, index) => ({
        kind,
        path: `${kind} ${index + 1} "${part.title}"`,
        title: part.title,
        decision: part.decision,
      })),
  ),
];

/** Every reference whose file must hold it: its path in the Visual, its
 *  label (to be found in the file; none, and the file must only be there),
 *  the file, and the revision it is on: the base for what was there before,
 *  the branch for what is there now. Each field of a data model is a
 *  reference in the model's file. */
export const visualReferences = (
  visual: VisualBlocks,
): ReadonlyArray<{
  readonly path: string;
  readonly label: string | undefined;
  readonly file: string;
  readonly revision: "branch" | "base";
}> => [
  ...(visual.flows ?? []).flatMap((flow, index) =>
    flow.steps.flatMap((step, at) =>
      (["element", "action", "result"] as const).map((field) => ({
        path: `flow ${index + 1} "${flow.title}", step ${at + 1} ${field}`,
        label: step[field].label,
        file: step[field].file,
        revision: "branch" as const,
      })),
    ),
  ),
  ...(visual.interfaces ?? []).map((contract, index) => ({
    path: `interface ${index + 1} name`,
    label: contract.name.label,
    file: contract.name.file,
    revision: "branch" as const,
  })),
  ...(visual.unchanged ?? []).flatMap((unchanged, index) =>
    unchanged.items.map((item, at) => ({
      path: `unchanged ${index + 1}, ${at + 1}`,
      label: item.label,
      file: item.file,
      revision: "branch" as const,
    })),
  ),
  ...(visual.dataModels ?? []).flatMap((model, index) => [
    {
      path: `dataModels ${index + 1} name`,
      label: model.name.label,
      file: model.name.file,
      revision: "branch" as const,
    },
    ...model.before.map((field) => ({
      path: `dataModels ${index + 1} before`,
      label: field.label,
      file: model.name.file,
      revision: "base" as const,
    })),
    ...model.after.map((field) => ({
      path: `dataModels ${index + 1} after`,
      label: field.label,
      file: model.name.file,
      revision: "branch" as const,
    })),
  ]),
  ...(visual.permissions ?? []).map((permission, index) => ({
    path: `permissions ${index + 1} action`,
    label: permission.action.label,
    file: permission.action.file,
    revision: "branch" as const,
  })),
  ...(visual.automations ?? []).map((automation, index) => ({
    path: `automations ${index + 1} handler`,
    label: automation.handler.label,
    file: automation.handler.file,
    revision: "branch" as const,
  })),
  ...(visual.removals ?? []).map((removal, index) => ({
    path: `removals ${index + 1} removed`,
    label: removal.removed.label,
    file: removal.removed.file,
    revision: "base" as const,
  })),
];

/** A picture's example read as words: its location, its title, its items. */
const pictureWords = (example: VisualPicture) =>
  ` (${[example.location, example.title, ...example.items.map((item) => [item.text, item.badge].filter(Boolean).join(", "))].filter(Boolean).join("; ")})`;
const end = (text: string) => text.trim().replace(/[.!]+$/, "");

/** An example read as words: its title, then each item. */
const sample = (example: VisualExample | undefined) =>
  example
    ? ` (for example: ${[example.title, ...example.items.map((item) => [item.text, item.badge].filter(Boolean).join(", "))].filter(Boolean).join("; ")})`
    : "";

/** A thing as a reader meets it: its description, then its label. */
const thing = (reference: { readonly description: string; readonly label?: string }) =>
  reference.label ? `${reference.description} ("${reference.label}")` : reference.description;
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** An action as a reader names it: its label, then its description. */
const act = (reference: { readonly description: string; readonly label?: string }) =>
  reference.label
    ? `"${reference.label}" (${lower(reference.description)})`
    : lower(reference.description);

/** The Visual read back as plain sentences, from its fields alone: what a
 *  reader with no other context takes from it. */
export const visualReadBack = (whole: ReviewVisual): string => {
  const { context, problem, solution: visual } = whole;
  const marked = [
    ...(problem.failingItems ?? []).map(
      (item) => `"${context.example.items[item - 1]?.text ?? "?"}" fails`,
    ),
    ...(problem.missingItems ?? []).map((text) => `"${text}" is missing`),
  ];
  const changed = (kind: "added" | "removed") =>
    visual.example.items.filter((item) => item.change === kind).map((item) => `"${item.text}"`);
  const listed = (
    items: ReadonlyArray<{ readonly description: string; readonly change?: string }>,
  ) =>
    items
      .map(
        (item) =>
          `${item.description}${item.change && item.change !== "unchanged" ? ` (${item.change})` : ""}`,
      )
      .join("; ");
  return [
    `Before: ${end(context.summary)}${pictureWords(context.example)}.`,
    `The problem: ${end(problem.summary)}${marked.length > 0 ? ` (${marked.join("; ")})` : problem.newFeature === true ? " (nothing was wrong: this is new)" : ""}, from ${problem.source === "goal" ? "the task's goal" : `decision ${problem.source}`}.`,
    `Now: ${end(visual.summary)}${[
      changed("added").length > 0 ? `added ${changed("added").join(", ")}` : "",
      changed("removed").length > 0 ? `removed ${changed("removed").join(", ")}` : "",
    ]
      .filter(Boolean)
      .map((part) => `; ${part}`)
      .join("")}.`,
    ...(visual.flows ?? []).map((flow) =>
      [
        `${flow.title}. ${flow.location}: ${flow.steps.map((step) => `${act(step.action)} on ${lower(thing(step.element))}${sample(step.element.example)} leads to: ${lower(thing(step.result))}${sample(step.result.example)}`).join("; then ")}.`,
        ...(flow.failures ?? []).map(
          (failure) =>
            `If ${lower(failure.cause)} at ${act(flow.steps[failure.step - 1]?.action ?? { description: "?" })}: ${lower(failure.result)}.`,
        ),
      ].join(" "),
    ),
    ...(visual.interfaces ?? []).map((contract) =>
      [
        `${VISUAL_INTERFACE_KINDS[contract.kind]}, ${thing(contract.name)}${contract.added ? " (new)" : ""}: ${contract.summary}`,
        ...(contract.input.length > 0 ? [`Input: ${listed(contract.input)}.`] : []),
        `Output: ${listed(contract.output)}.`,
        ...(contract.errors.length > 0 ? [`Errors: ${listed(contract.errors)}.`] : []),
      ].join(" "),
    ),
    ...(visual.unchanged ?? []).map(
      (unchanged) =>
        `${unchanged.title}: these stay as they were: ${unchanged.items.map(thing).join(", ")}.`,
    ),
    ...(visual.dataModels ?? []).map(
      (model) =>
        `${model.title}: ${lower(thing(model.name))} held ${model.before.map((field) => lower(field.description)).join(", ") || "nothing"}; now ${model.after.map((field) => lower(field.description)).join(", ") || "nothing"}. Existing data: ${model.existingData}.`,
    ),
    ...(visual.permissions ?? []).map(
      (permission) =>
        `${permission.title}: ${lower(thing(permission.action))} — before, ${permission.before}; after, ${permission.after}.`,
    ),
    ...(visual.automations ?? []).map(
      (automation) =>
        `${automation.title}: when ${automation.trigger}, ${lower(thing(automation.handler))} runs by itself; a person notices ${automation.result}.`,
    ),
    ...(visual.removals ?? []).map(
      (removal) =>
        `${removal.title}: ${lower(thing(removal.removed))} is removed; instead, ${removal.replacement}.`,
    ),
    ...(visual.unsupported ?? []).map(
      (gap) =>
        `No block fits: ${gap.item}, because ${gap.reason}. It needs a block "${gap.block.name}": ${gap.block.description}, with ${gap.block.fields.join(", ")}.`,
    ),
  ].join("\n");
};
