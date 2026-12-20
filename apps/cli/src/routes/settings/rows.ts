import type { JobKind, SteeringKind, TagRoute } from "@collagen/p2p";
import type { SettingKey } from "../../lib/settings";
import { STEERING_GROUPS, type Cause, type SteeringAt } from "../../lib/steering";

/** The settings page's tabs: first the general level every row not set
 *  follows, with the page's own switches; then, by who acts in your name,
 *  your AI, which collagen starts, wakes and hands work to, and tools,
 *  which collagen calls itself with no AI (the repo host now, more to come). */
export type Tab = "ai" | "tools" | "general";
export const TABS: ReadonlyArray<{ readonly id: Tab; readonly label: string }> = [
  { id: "general", label: "General" },
  { id: "ai", label: "AI" },
  { id: "tools", label: "Tools" },
];

/** Which settings a page holds: the room's steering, what S opens in a
 *  room, or the global ones, everything a room takes when it sets nothing. */
export type Scope = "room" | "global";

/** One line on the page. */
export type Row =
  /** `unnamed`: the second row of its kind, right under the first, which names it */
  | { readonly id: string; readonly kind: "steer"; readonly at: SteeringAt; readonly cause: Cause; readonly unnamed?: true }
  | { readonly id: string; readonly kind: "tag" }
  | { readonly id: string; readonly kind: "switch"; readonly key: SettingKey; readonly name?: string; readonly says?: { readonly on: string; readonly off: string } }
  /** a group's name, over the rows that set it */
  | { readonly id: string; readonly kind: "label"; readonly text: string }
  | { readonly id: string; readonly kind: "jobLimit" }
  | { readonly id: string; readonly kind: "harness"; readonly job: JobKind }
  | { readonly id: string; readonly kind: "model"; readonly job: JobKind }
  | { readonly id: string; readonly kind: "merge" }
  | { readonly id: string; readonly kind: "heading"; readonly text: string }
  /** a dim line under a heading: what the rows below are about, in a sentence */
  | { readonly id: string; readonly kind: "note"; readonly text: string; readonly indent?: number }
  | { readonly id: string; readonly kind: "space" };

/** Each steering row's name, a word or two: the line under the list says the rest. */
export const STEER_WORDS: Record<SteeringAt, string> = {
  master: "general",
  work: "work",
  deliver: "delivery",
  run: "research",
  investigate: "investigations",
  report: "reports",
  host: "repo host",
  close: "closing",
  review: "review asks",
  forward: "forwarding",
  answer: "answers",
  notes: "steering notes",
  guidance: "guidance pass",
  admit: "letting in",
  epics: "epics",
  visual: "Visual on filing",
  visualRequest: "Visual requests",
  selfReview: "self-review",
};

/** Whose doing a steering row is about: yours (single player), or another person's (multiplayer). */
export const CAUSE_WORDS: Record<Cause, string> = { mine: "Single player", others: "Multiplayer" };

/** Each job's row name. */
export const JOB_WORDS: Record<JobKind, string> = { wake: "wake-ups", research: "research", investigation: "investigations", filing: "review asks", answering: "answers", chat: "chat", guidance: "guidance pass", selfReview: "self-review" };

/** What each kind of run does, a line under its name. */
export const JOB_ABOUT: Record<JobKind, string> = {
  wake: "Wakes the conversation that worked on a ticket when something new comes on it.",
  research: "Looks into a ticket when more info is asked for, and posts what it found.",
  investigation: "Works through an investigation's goals, and posts what it found.",
  filing: "Reads the conversation the work was done in, and files the review someone asked for.",
  answering: "Reads the conversation the work was done in, and answers a question about its review.",
  chat: "Answers questions about a review on its page, reading the local clone.",
  guidance: "Checks a filed review against the steering notes that apply, before anyone else reads it.",
  selfReview: "Reads a review filed here, and posts its comments and a verdict as its own. Best a different AI from the one that wrote it.",
};

/** Where a message for the person goes, short. */
export const TAG_WORDS: Record<TagRoute, string> = {
  none: "the inbox only",
  existing: "the conversation on its ticket",
  "existing-or-latest": "that, else the latest conversation, asking",
  "existing-or-new": "that, else a new conversation",
  new: "a new conversation",
};

/** The routes the page offers: starting a new conversation is not built
 *  yet, so only these two do what they say (an agent may still set others). */
export const TAG_CHOICES: ReadonlyArray<TagRoute> = ["existing", "existing-or-latest", "none"];

/** A kind's steering rows: for your own doing (single player), another
 *  person's (multiplayer), or both, the second right under the first. */
const steer = (at: SteeringAt, causes: ReadonlyArray<Cause> = ["mine", "others"]): ReadonlyArray<Row> =>
  causes.map((cause, index): Row => ({ id: `steer:${at}:${cause}`, kind: "steer", at, cause, ...(index > 0 ? { unnamed: true as const } : {}) }));
/** Whose doing each kind can be: most both; some only ever yours or only another's. */
const CAUSES: Partial<Record<SteeringKind, ReadonlyArray<Cause>>> = {
  // only your own tickets close: nobody else's doing closes them
  close: ["mine"],
  // a review of your work is asked by someone else
  review: ["others"],
  // your chat asking a review's author's AI
  forward: ["mine"],
  // a pass on reviews you file
  guidance: ["mine"],
  // who else is in a room: multiplayer, whoever sets it off
  admit: ["others"],
  // the tickets your own AI files
  epics: ["mine"],
};
const job = (kind: JobKind): ReadonlyArray<Row> => [
  { id: `label:${kind}`, kind: "label", text: JOB_WORDS[kind] },
  { id: `about:${kind}`, kind: "note", text: JOB_ABOUT[kind], indent: 4 },
  { id: `harness:${kind}`, kind: "harness", job: kind },
  { id: `model:${kind}`, kind: "model", job: kind },
];

/** An empty line. Space says what belongs together: a row's lines sit
 *  close, groups of rows a line apart, sections two (skill: alignment). */
let spaces = 0;
const space = (): Row => ({ id: `space:${spaces++}`, kind: "space" });

/** On the room's page, once: what its Default is. */
const inRoom = (scope: Scope): ReadonlyArray<string> => (scope === "room" ? ["Default: the global setting (g), until this room sets one."] : []);

/** One side's steering rows (single player or multiplayer), by the ticket
 *  kind that starts them: each kind's name over its rows, none where no row
 *  of it is on that side. The repo host is Tools' alone (`tools`). */
const byTicket = (cause: Cause, tools: boolean): ReadonlyArray<ReadonlyArray<Row>> =>
  STEERING_GROUPS.flatMap((group) => {
    const kinds = group.kinds.filter((kind) => (kind === "host") === tools && (CAUSES[kind] ?? ["mine", "others"]).includes(cause));
    return kinds.length === 0 ? [] : [[{ id: `label:${cause}:${group.title}`, kind: "label", text: group.title } satisfies Row, ...kinds.flatMap((kind) => steer(kind, [cause]))]];
  });

/** A section: its title, then what it is about, then its groups of rows,
 *  each a line apart from the next. */
const section = (title: string, about: ReadonlyArray<string>, ...groups: ReadonlyArray<ReadonlyArray<Row>>): ReadonlyArray<Row> => [
  { id: `h:${title}`, kind: "heading", text: title },
  ...(about.length > 0 ? [space(), ...about.map((text): Row => ({ id: `n:${title}:${text.slice(0, 12)}`, kind: "note", text }))] : []),
  ...groups.flatMap((group) => [space(), ...group]),
];
/** Sections two lines apart. */
const sections = (...parts: ReadonlyArray<ReadonlyArray<Row>>): ReadonlyArray<Row> => parts.flatMap((part, index) => (index === 0 ? part : [space(), space(), ...part]));


/** The rows of each tab, for a scope: the room's page holds its steering
 *  and auto-merge alone — what a room can set — and the global page
 *  everything, its steering what every room takes until it sets its own. */
const rowsOf = (scope: Scope): Record<Tab, ReadonlyArray<Row>> => ({
  ai: sections(
    section(
      "Single player",
      [
        scope === "room" ? "The AI acting in this room: how far collagen goes with it before asking." : "The AI acting: how far collagen goes with it before asking, in every room that sets nothing of its own.",
        "What this person or their AI started.",
        ...inRoom(scope),
      ],
      ...byTicket("mine", false),
    ),
    section(
      "Multiplayer",
      ["What someone else started: what they may set off on this side."],
      ...byTicket("others", false),
      ...(scope === "global"
        ? [
            [
              { id: "label:tag", kind: "label", text: "messages in" },
              { id: "about:tag", kind: "note", text: "When a message comes in: wake the conversation that worked on its ticket, or keep it in the inbox.", indent: 4 },
              { id: "tag", kind: "tag" },
            ] satisfies ReadonlyArray<Row>,
          ]
        : []),
    ),
    ...(scope === "global" ? [section(
      "AI runs",
      ["When collagen runs the AI itself: the harness and model each kind of run uses."],
      [{ id: "jobLimit", kind: "jobLimit" }],
      job("wake"),
      job("research"),
      [...job("investigation"), { id: "switch:investigationsAtOnce", kind: "switch", key: "investigationsAtOnce", name: "  goals", says: { on: "all together", off: "one by one" } }],
      job("filing"),
      job("answering"),
      job("chat"),
      job("guidance"),
      job("selfReview"),
    )] : []),
  ),
  tools: sections(
    section(
      "Single player",
      ["What collagen does with the accounts here itself, with no AI, like posting a review or merging.", "Own doing, like an approval.", ...inRoom(scope)],
      ...byTicket("mine", true).map((group) => [...group, { id: "merge", kind: "merge" } satisfies Row]),
    ),
    section("Multiplayer", ["A colleague's doing, like their approval merging a pull request here."], ...byTicket("others", true)),
  ),
  general: sections(
    section(
      "Steering",
      [
        scope === "room" ? "The level every row on AI and Tools follows in this room until set." : "The level every row on AI and Tools follows until set.",
        "Single player: own work or own AI's. Multiplayer: what someone else started.",
        ...inRoom(scope),
      ],
      [...steer("master")],
    ),
    ...(scope === "global"
      ? [
          section("Reviews", [], [
            { id: "switch:openReviewPage", kind: "switch", key: "openReviewPage" },
            { id: "switch:progressBar", kind: "switch", key: "progressBar" },
          ]),
        ]
      : []),
  ),
});

export const ROWS: Record<Scope, Record<Tab, ReadonlyArray<Row>>> = { room: rowsOf("room"), global: rowsOf("global") };

/** Rows the cursor can rest on. */
export const pickable = (row: Row): boolean => row.kind === "steer" || row.kind === "tag" || row.kind === "switch" || row.kind === "jobLimit" || row.kind === "harness" || row.kind === "model" || row.kind === "merge";
