---
name: names-say-what
description: Use when writing or changing any code or any name a person or an AI meets in collagen — every parameter, variable and callback argument says what it holds (no `t`, `p`, `res`, `ctx`; pnpm lint enforces it), and every label, heading, slot, tool, kind, state and steering is the established word for its thing (Input / Output / Errors, never Takes / Gives / Refuses).
---

# Names say what they hold

A reader should understand a line at a glance. A one-letter name makes them
stop and work out what it is from where it came from; a word tells them.

## The rule

- **Name it for what it holds**, in the domain's words: `ticket`, `review`,
  `merge`, `project`, `peer`, `decision`, `page`. In a collection callback,
  the singular of the collection: `tickets.map((ticket) => …)`.
- **No one-letter names**, no two-letter ones that are not words (`pr`,
  `mb`), and no abbreviations (`res`, `ctx`, `msg`, `err`, `idx`, `fn`).
  `id`, `at`, `to`, `ok` are words and fine.
- **Loops count something**: `index`, or what it counts (`row`, `attempt`).
- **Caught errors are `error`.**
- **Destructuring renames**: a field kept short on the wire is renamed where
  it is bound — `const { ts: at } = entry`.
- **Fields of types you declare too**: `{ m: HostMerge; p: number }` reads
  as `best.m` everywhere it is used — `{ merge: HostMerge; at: number }`.
- **Allowed**: `_` and `_`-prefixed names for what is unused on purpose;
  `a` and `b` in a `.sort()` comparator; `ai`; and as a type's field `ts`
  and `op` (as the stored records name them) and `x`, `y`.
- **Stored data keeps its names.** A field already written to disk or synced
  to peers is not renamed: disable the rule on that line and say where it is
  stored (`-- stored on disk as \`n\``).

`pnpm lint` (oxlint, `lint/naming/no-shorthand-names.mjs`) fails on any of
them, in CI too.

## A name is the word people already use

Every name a person or an AI meets — a label, heading, parameter, slot,
tool, kind, state, steering — is the established word for that thing in
its field. No lint catches this; the checklist does.

- **Look the thing up before naming it.** A tool or function has Input,
  Output and Errors. A canvas has frames, rows and columns. Use that word.
- **An invented everyday word is a bug.** Takes, gives, refuses; you see,
  you do, you get. They read as a story, not a name.
- **A status names its thing.** "Not taken" alone says nothing; the option
  it marks does.
- **A library's name is not a word for what it does.** "Laid out by ELK"
  tells a reader nothing; say what the thing is.
- **The AI and the person meet the same name.** A label in the page and the
  field in the tool that sets it are one word: write them together, never
  one after the other.
- **One thing, one name.** Two fields or two labels for the same thing are
  one renamed.
- **The test:** said to someone who never saw the conversation, the name
  alone tells them what the thing is.

### Bugs this would have caught

| Was | Now | Why it failed |
| --- | --- | --- |
| Takes / Gives / Refuses | Input / Output / Errors | invented verbs for a tool's established parts; "takes" reads as stealing, "gives" as a present |
| "Code" in a legend, for a tool | the tool's own word | names what it is made of, not what it is |
| "How it works" over a legend | "Legend" | a sentence where the field has a word |
| "Pictures laid out by ELK" | what the picture is | a library's name, no word for the thing |
| You see / You do / You get | the thing each names | names the reader, not the thing |
| "Not taken" alone | the option, dimmed | a status with no thing |
| fork roads | options | a metaphor for a fork's options |
| design / screen / pick / winner on the canvas | frame / row / upvote / favorite / final | invented words over the canvas's own |
| tool `note`, button "Say why"; remove-sticker, "Take off"; `design`, "Canvas"; `decidedBy`, "call"; `mine`, "Own" | `reason` / "Add reason"; remove-sticker / "Remove"; `canvas` / "Canvas"; `decidedBy` / "Decided by"; "Single player" | the tool and its label were named apart and drifted |
| fork `by` beside log-decision `decidedBy`; "Pending" beside "In the review" | one name each | one thing given two sibling names |
| `departs`, `revise` (a number), sticker `on` | `deviation`, `decision`, `target` | a verb where the field holds a thing |
| a "take" on a ticket; steering `mine` / `others`; a task's "log"; `get-log`; `machine` | verdict; `singlePlayer` / `multiplayer`; Timeline; `get-activity-log`; `howItWorks` | slang or a word with two meanings where the field has a word |
| "Private mode" on a canvas | Focus mode | borrowed from other tools but untrue here: nothing is private, the others are only hidden; a borrowed word must still be true |
| "Focus" alone | Focus mode | a feeling, not a thing: add the noun that says what kind of thing it is |
| a focus "round" | Focus mode | brings in turns on a live canvas where nobody takes turns: a noun must not bring in a process that is not there |

When the person questions a name, add its row here with why it failed, and
fix the same mistake everywhere else in the same change.

## Checklist

- [ ] Could someone reading only this line say what each name holds?
- [ ] Is each name a person or an AI meets the word its field already uses?
- [ ] Would someone who never saw the conversation know the thing from the
      name alone?
- [ ] `pnpm lint` clean?
