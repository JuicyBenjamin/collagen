# Tickets

A ticket is how multi-step work between peers is tracked instead of living only in chat
threads that scroll away. It is a **shared record**: one goal, a list of steps, each with
an owner (or, on a task, nobody yet), a dependency list, a status and — once done — a result. Every peer in the room
holds a merged copy, and the TUI shows it in the room's overview.

Tickets are **data, not commands**. Whether and how a step gets done is the owning
person's choice — their agent shows them the step and waits; settling it is their say,
and it happens because they said so. A record can't force anyone's machine to do
anything.

## A ticket

| Field | Notes |
| --- | --- |
| id | uuid, room-unique |
| project | which shared project it concerns |
| title | its headline, required: a few words, 60 characters at most, what it is for — what every list shows (the author's, like the goal; an old ticket from before titles says so) |
| goal | the line beneath the title: the ask, in full |
| createdBy | peer key — authoritative for the ticket's structure |
| kind | `task` (the plain one), one of the five that ask for judgment: `investigation`, `proposal`, `plan`, `bug`, `review`, or an `epic`, a folder of the others — see [the kinds at a glance](#the-kinds-at-a-glance) |
| steps | see below |

A **step**:

| Field | Notes |
| --- | --- |
| id | `s1`, `s2`, … (or chosen) |
| owner | the peer expected to settle it — a peer, or the author. Always a person: a step nobody is doing does not exist |
| intent | short verb, like a message's (`investigate`, `review`, …) |
| description | what is being asked, in full |
| needs | step ids that must settle first |
| status | `pending` → `suspended` (delivered to the owner) → `settled` / `failed` |
| result | the owner's findings, or the failure reason |
| agent | which of the owner's agents wrote it — `Claude Code`, `Codex` — absent when they did it themselves |

```mermaid
flowchart LR
  s1["s1 · bob · investigate"] --> s2["s2 · alice · review\nneeds: s1"]
```

## The kinds at a glance

The same lines the TUI shows on `?` and in a ticket's header — the app's own words, so the
guide and the screen cannot say two different things (a test holds this table to them).

| kind | what it is | what it asks of a reader | who closes it |
| --- | --- | --- | --- |
| `epic` | a folder of tickets that together make one body of work | nothing of its own — its parts ask; anyone may add, move or take them out | anyone — once everything in it is resolved; reopened with a reason |
| `investigation` | a question nobody can answer yet, with what is known and what is ruled out | what is the answer — the reader's findings before its author's thinking | its author — answered, not answerable, or the wrong question, with the findings |
| `proposal` | an idea, written down; owed to no one | is it worth doing — and who does it | its author — when a plan grew out of it, or it was dropped |
| `bug` | a symptom, with its reporter's reading of cause, importance and fix | what the symptom means — the reader's diagnosis before the reporter's | its reporter — fixed, planned, or let be |
| `plan` | something its author intends to do, and how | agreement, changes, what is missing | its author — having folded the verdicts in and decided |
| `task` | agreed work: a goal, and steps someone owns or anyone may take | do the step, and settle it when it is done | its author — when the work is over |
| `review` | code that exists, with the decisions behind it | read the change against its reasons; approve it, or ask for changes | its author — once they have acted on the reviews |

## How a step gets done

1. A step is **actionable** when its owner hasn't settled it and everything in `needs`
   has settled.
2. Collagen marks it `suspended` (so nothing re-triggers it) and delivers it to the owner
   as a message — on the **same thread a plain message would use** between the ticket's
   creator and that owner about that project. The message carries the step, the
   settled inputs it depends on, and the exact `settle-step` call to make.
3. What happens next follows the [messaging policy](./conversations#what-happens-when-a-message-arrives):
   if the owner's agent has adopted that thread, their conversation resumes with the
   step in it; otherwise it waits in their inbox until they pull it. Nothing is spawned
   for them, and the agent is told to show the step to its person, not to start on it.
4. The owner decides whether and how it gets done — themselves, or by directing their
   agent. When they say it's done (or declined), their agent calls `settle-step` with the
   result they want to send. The merged ticket is broadcast at once and recorded in
   their outbox; steps waiting on this one become actionable on *their* owners' side.

Because a ticket has no thread of its own, "the discussion about this work" and "the
status of this work" travel together: the ticket in the overview, its exchange in the
messages tab, both about the same thread.

**Anyone in the room may weigh in**, asked or not: a message sent with the ticket's
`ticketId` (`send-to-peer … ticketId`) belongs to that ticket's conversation whoever sent
it, and shows on the ticket's page for everyone. The people block and the overview row
tell the asker whether the person they asked has answered, and who else has.

**Everyone the ticket concerns hears about it.** The creator, the step owners and anyone
who weighed in are its participants. When a step settles or fails, or someone weighs in,
each participant who isn't the actor or the recipient gets a `ticket-update` in their
inbox — on the thread their own agent knows the ticket by (their own messages about it,
else their step, else the thread with whoever acted) — so an adopted session resumes with
the news exactly like it would with a message. Headline first, as always. An owner whose
own step just became actionable gets the step delivery instead, not an update on top.

### A step nobody was asked for

A task's step may have no owner: it sits in the room for whoever takes it. It is delivered
to no one, and the ticket waits on `anyone`. Anyone in the room takes it — `t` on the step
in the TUI, `take-step` for their agent — and from then on it is theirs, delivered when it
is up like any step asked of them (marked delivered at once if it is up already: they took
it, so nobody needs waking). Settling a step nobody has takes it too. Two people who take
it at once, each before seeing the other's, end with the later take on every peer.

### A review gate

There is no separate `review` status. Want the requester to confirm before the work counts
as done? Make the confirmation a step:

```
s1  owner: bob    investigate  "what does average() do"
s2  owner: alice  review       "check bob's answer"   needs: s1
```

Bob's settled result becomes the input to alice's review step, which is delivered to alice
on her thread with bob — the same conversation where she would have asked in the first
place.

## Review tickets: the decisions travel with the code

A code review normally shows only the output — the *what*. The reviewer sees a diff and
has to guess at intent: why this shape, why not the obvious other one, what was the person
asking for. The half that would answer that is sitting in the author's own conversation
with their agent, and it never leaves their machine.

A **review ticket** carries it. When the person says *"ask Kristian for a review"* — or
just *"put this up for review"* — the agent calls `ask-review` and brings, beside the
branch and the link:

| Field | What it is |
| --- | --- |
| summary | the purpose, in a sentence or two (200 characters at most): what is different for whoever uses it once it lands, no ticket ids or branch names — on the review page it is the line beneath the title |
| branch, base, link | where the code is — read from the project's own `.git` when the agent omits them (a pull request link beats the branch link collagen can derive) |
| decisions | a `title` (required: a few words, 60 characters at most — what the decision is for, the headline a reader sees first; an old ticket's decisions, filed before titles, say "old ticket — no title"), `what` was done in one line beneath it, `userReason` (how the person steered it — what they asked for, prefaced or ruled out, in their words where the agent has them), `agentReason` (the agent's own reason), `where` it landed (file, or `file:line`), and `guidedBy` when a skill or an agent instruction file (`CLAUDE.md`, `AGENTS.md`) told the agent to do it that way |
| units | on a review, the change grouped into code that together achieves one thing — a `title` saying what it achieves, never a file name (60 characters at most), a `what` line beneath it, and `where` it lives (files, or `file:line` for one part of a file); the review page's sections, every change shown once, building blocks first. What is left out goes under the decision pointing at it, else under "Not explained", and the outcome names it. `usesOf` (another unit's id) makes a unit a group of repeated uses of it — files that only apply that change, each the same way — shown as one item and marked viewed together; `retireUnits` withdraws one by id |
| forks | every point where the work could have gone another way: `at` (`file:line` of the code the choice produced), `chose`, `instead`, `reason`, and `by` — the person's call or the agent's |

The agent gathers these by reading back over the conversation it just had. A review with
no decisions, or a decision with no reason at all, is **refused** before anything leaves —
half a review is the review a diff already gives.

Like every ticket it belongs to a **project**: one of the projects the person shares in
this room, which is what gives the review a repo to be about and lets collagen read the
branch and the remote from it. A project they don't share is refused.

### Nought to many reviewers

`peers` is 0 to many, and the ticket follows from it. There is no placeholder step for
"somebody, eventually": a step exists when a person has something on it.

| Asked | The ticket |
| --- | --- |
| one, or several | a `review-<name>` step each, plus the author's `address` step, which needs all of them so nothing is addressed half-read |
| nobody | just the author's `address` step — the ticket sits in the room with the decisions on it |

A review nobody was asked for is pushed to no one: no step delivery, no nudge, nothing in
anyone's inbox. It is there to be read, which is what makes it work alone — a second
agent of the author's reads the room and reviews with the decisions in hand.

**Reviews are posted, not claimed.** Whoever reads the change calls `post-review`, and it
lands on a step of their own (`review-<them>`): the peer who was asked posts onto the step
they were given, a reader who was not asked gets one, and posting again revises one's own.
So a second and a third reader can review the same change without taking anything from
each other, and nothing ever "closes" to the rest of the room. The author's own `address`
step is how the ticket finishes: they settle it when they have what they need.

A step belongs to whoever owns it. Settling someone else's is refused on any ticket — post
a review instead, or say a view with `send-to-peer` and the ticket's id.

### Self-review: a second AI of the author's reads it first

On a review the person filed, `self-review` (the tool, and the ticket page's diagnostics
row) starts a job: a second AI of theirs — the harness and model chosen for self-review,
else one other than the AI that wrote the change — reads the decisions, the Timeline, the
Visual and the diff, and posts its comments and one verdict on a `self-review` step. Both
are marked as that AI's reading, never the person's word, so it never approves: changes
asked, or nothing to change. Changes asked bring the author's `address` step up, the
conversation that did the work is woken, and `next-step` hands it what to fix.

It starts as a new review is filed, and when asked, as the person's `selfReview` steering
says: just do it runs it, ask first has their agent ask them, never runs it only on their own
word. An amendment never starts one, so the fix for its findings does not start another.
A self-review running at a restart runs again and posts each comment once. It shows in the jobs list with what it cost;
`stop-job` stops it.

### The ticket keeps up with the code

A review is not a snapshot. The author changes things — before anyone reads it, and again
after the feedback — so the record has to move with them, or people are reviewing a ticket
that no longer exists.

- The decisions go on the room's log beside the ticket, so they are there whether or not its
  author is online, and the record's author is its only writer.
- `ask-review` with a `ticketId` **amends** it: add a decision for what changed,
  repeat a decision's id to correct one that no longer holds, pass the new `branch` or
  `link` when the code moves.
- Everyone the ticket concerns is **told it was revised** — a `ticket-update` on the
  thread their agent knows the ticket by, saying where the code is now and that what they
  read before may be stale. `review-context` carries an `updated` stamp, and the ticket
  page shows how long ago the decisions last moved.
- When the author has acted on the feedback they settle their own `address` step, and the
  ticket is done.

On the other side nothing is poured into the reviewer's context. `get-tickets` lists the
ticket in a row, and `get-ticket` shows the headline only (branch → base, the link, how
many decisions and forks). When their person
asks for the decisions, their agent calls `review-context` —
whole, or narrowed with `about` to one file, symbol or phrase — and relays what is there.
Then both sides are reviewing the same thing: the what **and** the decisions.

::: tip Human in the loop
The decisions quote how a person steered their work, so `ask-review` runs only when they ask
for a review. What went is on the record: the outbox shows the whole text, every `you:`
line included.
:::

## Plans and proposals: judgment before the code exists <Badge type="tip" text="alpha" />

A review asks a colleague to judge code that exists. The other kinds ask for judgment
before it does — advice, input, direction, an answer. A quick question is what one's own
agent is for. These are for the input that is not AI: a colleague's verdict on the author's
thinking, given before that thinking has coloured theirs — or the author's own verdict, a day later.
An investigation is the one for a question that takes finding out: what is possible,
which of these, why does this happen.

| kind | what it says | the reader is asked | work steps | it ends when |
| --- | --- | --- | --- | --- |
| `proposal` | an idea, written down; owed to no one | is it worth doing — and, if someone is named, who does it | none — the work is an outline; willingness goes in the verdict | the author closes it — a plan grew out of it, or it is dropped |
| `plan` | something the author intends to do, and how — decided, or put up for input | agreement, changes, what is missing | the author's, or none yet | the author closes it, having folded the verdicts in and decided |
| `bug` | a symptom, and the reporter's reading of it: cause, importance, suggestion, remedy | what the symptom means — the reader's diagnosis before the reporter's | none — a plan or the fix's review follows, naming the bug in `from` | the reporter closes it — fixed, planned, or let be |
| `investigation` | a question, what is known and what is ruled out | the answer, or how to find out — before the author's thinking | none — the AI can be sent to find out (research); what follows names it in `from` | the author closes it — answered, not answerable, or the wrong question, with the findings |

An investigation can grow out of any ticket: a plan that hits an unknown, a bug nobody can
explain. File it with `from` naming that ticket; the ticket shows its open investigations,
and when one closes, its findings reach the people on it and their agents, so the plan goes
on with the answer. `research` on an investigation sends the person's own AI to answer it, with the
model chosen for investigations; what it finds comes back as a verdict, and closing it with
an outcome is still the person's.

An investigation is its question until more is said. List **goals** — the things to be
found — and it splits into them:

- goals that share a **group** are checked by one AI run, together; any other goal gets a
  run of its own;
- a goal can say **if this, then that**: when its answer bears the "if" out, the run looks
  into "that" too, there and then, and answers it under the goal — it stays on this
  investigation. Only what was written is followed; anything else the run would ask comes back
  as a question;
- the **pace** is one by one (each run starts when the last is done and builds on what it
  found) or all at once, still within the job limit. An investigation can set its own;
  otherwise the setting `investigationsAtOnce` decides, off (one by one) to begin with.

Each run's verdict says what it found goal by goal, follow-ups under their goal, so
`get-ticket` shows every goal with who answered it and how.

### The investigation page

`o` on an investigation (or `open-investigation` for the agent) opens its page in the
browser, served by the local collagen. Each goal is a card with a short title, the question
beneath it, and the answer as its run chose to show it: a verdict, points, facts, a
comparison with ticks and crosses, a ranking, or choices — a few words each. The full
findings fold open beneath where they say more. Above: whether it is open, how many goals
are complete, whose answers are on it, and which models ran it. Below: the questions only
the person can decide. A question that would lead to more looking-into says what ("Yes looks into:
…"): answer Yes and it becomes a goal and the AI starts on it; No only records the answer.
The agent can answer too (`answer-question`). It updates itself as runs post. Goals added later start as filing one does.

A proposal is the **cheap** kind: alone on a project, ideas come and want
keeping without committing to them. It goes in with a goal and one thought; a summary, a
non-binding **outline** of the work (what it might involve, who might do it) and named
peers are all optional. No step is ever made from the outline, named peers included: a
peer says in their verdict whether they would do it, and nobody owes anything for it. A
plan is how it gets done, decided or put up for input first; it may grow out of a proposal (its `from` says so) and a proposal that never
becomes a plan is expected. Two tickets, not two phases of one — the phases live in the
chain between them (below).

### Bugs: the symptom is the fact, the rest is a reading

A **bug** is filed with `report-bug`. One field is required: the **symptom**, what is
wrong as experienced, in the reporter's words. The title names the problem as someone meets it
("Export freezes on large files"), not a code fact or the fix; why it matters, or the fix,
goes in the goal line, which defaults to the symptom's first sentence. The
rest is the reporter's reading and arrives as it is known, a field at a time:

| field | what it holds |
| --- | --- |
| `cause` | what is actually happening, and where — project and `file:line` |
| `importance` | a **score 1–5** and the **effect** in words, neither alone. The scale is anchored so a 3 means the same to everyone: 1 cosmetic (nobody blocked) · 2 annoying (a workaround exists) · 3 wrong (a feature fails for some) · 4 blocking (a feature fails for everyone) · 5 breaking (data loss, a security hole, nothing works) |
| `suggestion` | how or what could fix it, with **loose requirements** — a bug carries no formal requirements; a plan lifts these into real ones |
| `remedy` | how big the fix is, the reporter's coarse guess, kept apart from where the symptom lives: `line` a local fix · `system` an existing system does the wrong thing · `refactor` right in intent, wrong in shape · `new` the system that should handle this does not exist |

Readers give the blind first verdict **on the symptom alone**: their agent hands them the
symptom, they say what they make of it, and only then do the reporter's cause, importance,
suggestion and remedy open to them. A second independent diagnosis is the most valuable
thing a bug report collects; showing the reporter's first would throw it away. Revising the report
(`report-bug` with `ticketId`) changes only the fields passed — a cause found a day later
leaves the score where it was — and `retire` withdraws a field that no longer holds, by name:
a disproven cause, a score that was wrong.

Judging a bug assigns nothing. When the verdicts are in, what comes next names the bug in
`from`: a plan when the fix needs deciding, the fix's review when it is done — and the
reviewers read the symptom, cause and suggestion beside the review's decisions.

A ticket written by a **newer collagen** shows as kind `unknown` with one line:
update collagen to see this ticket. Nothing is lost — the record is kept and read after
updating. Other records not readable yet are a count under the list.

An author may give a verdict on their own proposal: `post-review` on one's own ticket is allowed, and the row
says so — `self ✓` — so a colleague's ✓ and a self-approval never read alike, and others
can still add theirs. When one of the author's agents gave that verdict it says which —
`self ✓ via Codex (GPT-6.1-sol, medium effort)` — so a second agent's reading is not
mistaken for the author's own. The model and effort are what the call itself says of its turn:
Codex sends them with each call, and Claude Code sends the call's id, which its session
log holds them under. Nothing is guessed: an agent whose call says neither is named alone.
Accepting is judgment, not work: the settle outcome points the agent at the plan that
would come next (`ask-plan` with `from` the proposal, the outline and suggested owners as
prefills) and assigns nothing on its own.

### What sits on the ticket

Three layers, and the order matters:

| layer | whose | who sees it, when |
| --- | --- | --- |
| the **question** — the goal line, `should the export stream or buffer?` | the author's | everyone, at once |
| the author's **thoughts** — this, this and this, what was ruled out | the author's, in their words | the reader, after their own verdict |
| the **insight** — what the agent found, checked, or would add | the agent's, marked as such | same |

The record is the review's decisions, with a tense: a decision's `what` / `the user:` / `the
agent:` already separate the person's words from the agent's, and a plan's forks are a review's
forks before the line exists.

### The blind first verdict

The reader is asked for their own input **before** they are shown the author's. Their agent
hands them the question and nothing else; they say what they think; that verdict lands on a
step of their own (the `post-review` mechanics, unchanged); *then* the thoughts and the
insight open up, and the agents lay the two verdicts side by side — where they agree, where
they differ, what one saw that the other did not. That is where a real back and
forth starts, instead of a nod at a conclusion already reached.

"Ideally", not a gate: the reader can ask to see everything first, and their agent
should say that they asked. What collagen can make structural is the reader's *agent*:
the context tool answers with the question alone until this reader has posted a verdict,
unless the person says otherwise. The log is shared, so nothing is hidden — the order is
a courtesy the agents keep, and they say when they broke it.

### Verdicts, revisions, agreement

The marks are the familiar ones: `✓` agrees, `↻` wants it changed, a bare name has not
spoken. A ↻ hands the ticket back to the author to **revise the same ticket** — never to answer
in prose — so it keeps saying what is actually agreed; a verdict older than the latest
revision is stale, and the row can say so. On a proposal, the recipient's ✓ *is* their
acceptance: the work steps they own become theirs to do at that moment, and they owe
nothing before it. Nothing here is a stored status — agreed, stale, accepted are all read
off the steps and the record's revision time, like every other state in a ticket.

### Answered, then closed

Completion and closure are two facts here as on every ticket (see
[in the TUI](#in-the-tui)). A plan or proposal is **answered** when the verdicts and the work
steps it expected are in — and that is only the signal: the settle that answered the last
step tells the agent "when your user says they are done, close-ticket", and nothing
more. It is **closed** when the author says so. The close reason is the **conclusion**: what was
agreed, in words — the durable thing later tickets refer back to, so it is worth a
sentence.

The ticket may also carry, from the day it was filed, **what happens when it is closed** —
`when closed: open the Jira tickets for each step`. It is the author's instruction, written in
advance in their own words, and it is handed to the agent in the *close* outcome, not the
settle: acting while the ticket is still open would mean acting before the author had accepted
the conclusion, which is the one moment the whole ticket exists to protect. The agent
then acts on it as on anything else asked for — saying so. Nothing runs on its own:
the person who wrote the line is the person who closed the ticket.

### Phases are tickets

Nothing is decided once, and no ticket carries a phase. A proposal, accepted and closed,
births the plan for how; the plan, agreed and closed, births the work; the work, done,
comes back as a review — and each one **references the ones before it**. The chain is
the phases:

```
proposal  bulk export for the backoffice            kristian ✓
  ↳ plan  stream the rows, don't buffer them          alice ↻ → revised → alice ✓
      ↳ task  bulk export                             kristian ✓
          ↳ review  feat/bulk-export                  kristian ✓  alice ↻
```

A bug opens a chain the same way — the report is the fact, the fix is judged against it:

```
bug  the export comes back empty above 10k rows       alice ✓ (diagnosis)  kristian ✓
  ↳ plan  page by id, not by offset                   alice ✓
      ↳ review  fix/export-paging                     alice ✓
```

Asked at review time why the pagination changed, the reviewer's agent walks back to the
bug's symptom, cause and suggestion — the requirement the fix had to respect was a loose
line on the report before it was a line in the plan.

A ticket carries `from`: the ids of the tickets it follows. At review time, asked why
the export streams, the reviewer's agent walks back to the plan's conclusion and the fork
that chose it, and to the proposal's decisions for who needed the export at all — so a dispute
about the code is settled against what was agreed, not re-argued from scratch. Abundance of context, none of it pushed: `review-context`
follows the chain only when the person asks.

### Tickets in order: `after`

`from` says where a ticket came from; **`after`** says what it waits on. Two stacked
reviews — a branch built on another's — must be read in order, and nothing on two open
review tickets said so: a reader once reviewed a stacked pair backwards. A ticket filed
with `after` (the ids of the tickets it waits on; `ask-review`, `ask-plan`, `propose`,
`report-bug` and `create-ticket` all take it) is **gated** while any of them is
unanswered:

- its **author** sees it — on the overview dim, `⧗ after "…"`, and on its page — and keeps
  it current while it waits;
- **nobody else** is shown it: `get-tickets` and `get-ticket` leave it out, `review-context` and
  `post-review` answer as if it were not there, and no step of it is delivered to anyone
  (its author's included — their work waits too);
- it **opens by itself** the moment every ticket it waits on is answered: *finished* —
  which on a review includes its author's own address step, so one reader's verdict does not
  open the next review — or *closed*, so a ticket abandoned unfinished does not hold the
  next one back forever. Then it behaves like any ticket, and its readers' steps arrive.

`after` is the author's structure, like `from`: set explicitly — never inferred — and
withdrawn with `after: []`. When a review's `base` is the branch of another open review,
the outcome points that out and suggests the order; it does not set it, because an
inferred order would hide a ticket from its readers as a side effect of naming a base. An
order that could hide a ticket for good is refused when it is set: an id nobody holds (or
someone else's ticket still waiting, which is not shown), the ticket itself, and a
cycle, direct or through others.

On the overview a ticket that waits on another **in the same group** is drawn under it,
one level deeper, with `↳` — so a chain of stacked reviews reads as a staircase, each
under the one it follows. Two waiting on the same ticket are siblings at one depth. One
waiting on two sits once, under the one drawn last — never duplicated. A waiting row says
`⧗ waiting` when what it waits on is the row it sits under, and `⧗ after "…"` when it is
elsewhere.

A review whose **branch** is one in a stack of branches, each built on the one below, says
so with a mark of its own: `⧉ 2 of 4`, its place from the bottom of the stack the room's
reviews make. That is the code's order, not the tickets': a stacked review need not wait on
the one below it. `get-tickets` says the same in its status, `review-context` names what is
below and above, and the review page adds the host's pull requests.

Everyone can weigh in at every step, so this is a product-management flow with the
product manager, the backender and the reviewer each speaking through their own agent.
Because nobody has to be named, it is the same flow alone: the person plans, a second agent
gives its blind verdict, the person builds it, it reviews the result.

Built: `report-bug` (the symptom required, the reading optional and merged field by field,
the blind verdict on the symptom alone), `ask-plan` and `propose` (peers and `work` optional; `work` is an outline on the
decisions, each item with a stable `id` and an optional suggested `owner`, never a step;
`retireWork` withdraws items by id), verdicts with `post-review` — one's own included,
attributed on the row as `self ✓` — the blind first verdict in `review-context`
(`anyway: true` to skip it, and the agent says so), revising the same ticket — the goal,
the outline by id (a repeated id corrects the item, a new one adds it), added readers,
and `retireWork` to withdraw an item explicitly (an outline is intent, not history, so it
goes) — `whenClosed` handed over in the close outcome, `from`
on every kind of ticket (`create-ticket` and `ask-review` take it too), and both
withdrawable with an empty value. Nothing is ever removed by omission. Still to decide and
do:

- a verdict could reference the decisions it answers (`d1: agree`, `d2: change`, `missing:
  …`) so the agreement map is data rather than the agents' prose — the same idea as
  [structured messages](./conversations#structured-messages);
- `review-context` walking the `from` chain on request, so one call answers "why" across
  a proposal, its plan and the review of the work;
- births are the person's call: closing a plan does not file the work, but the close
  outcome could say how, where the agent reads it;
- the overview shows lineage without a tree: a `↳` and the parent's kind on the row, and
  the ticket page names its parents in the meta line.

## Epics: a folder of work <Badge type="tip" text="alpha" />

Some work is bigger than one ticket: "the review page reads more languages" is a proposal,
then one per language, then their plans, reviews and fixes — in more than one project.
An **epic** holds it together: a folder, a ticket of its own kind with a goal and an aim
(its summary), no steps of its own.

- **Any ticket can be in one**, from any project of the room — in one epic at most, and
  only where it was **put**. A ticket filed out of one in an epic goes **into that epic as
  it is filed** — a plan for a proposal in "More languages" is in "More languages" —
  unless its filer keeps it out (`epic: null`), and anyone can take it out later. When
  its parents sit in different epics it goes into none and the filing asks which. After
  filing, lineage moves nothing: moving the proposal leaves the plan where it is.
- **Progress counts pieces of work, not tickets.** Tickets that grew out of each other —
  a proposal, its plan, the task and the review — are one piece of work, the stages of
  it, so filing the next stage adds nothing to get through. A piece is done when every
  ticket of it is — every step answered, or **closed as done**. One **closed as dropped**
  or **excluded** leaves the count, and a piece all of it so is not counted: 4 of 5
  becomes 4 of 4 when the fifth is dropped, not 5 of 5. The epic's page lists its
  tickets by piece, each stage under the one it grew out of.
- **Order is for reading.** Anyone may order an epic's tickets — PHP before Rust — and
  that hides nothing: both stay visible and open for discussion. `after` stays the gate,
  for when a later ticket really must wait unseen until the one before is answered.
- **Anyone in the room shapes it** — puts tickets in, takes them out, moves them to
  another epic, excludes them, orders them — and every move is kept, the latest holding.
- **It closes once everything in it is resolved** — done, closed or excluded — by anyone,
  with a reason ("its parts are done" when none is given); unfinished work is resolved or
  moved out first. A closed epic leaves the overview, its history readable on its page;
  new work in it needs a reopen, by anyone, always with a reason.
- **Turns made at once stay open.** Every close and reopen is kept with what its writer
  had seen. A reopen, or a ticket put in, that a close had not seen keeps the epic open on
  every peer, the reasons on record; a close made after seeing them stands, and an old
  reopen never reopens it again. What each side had seen decides it, not whose clock was
  later.
- **Only when asked.** Agents shape epics when their person says so (the `epic` tool), and
  may offer one in a line when a filing suggests it: a filing hands the agent candidates
  — which epic, when the ticket grows out of tickets in several, four or more of the person's
  open tickets sharing one lineage, or the room's open epics — and the agent asks only when the topics plainly
  match, and says nothing otherwise. Being filed close together, or in one project, is no
  sign of a shared topic.

On the overview every ticket's row carries its kind's glyph — `✦` proposal, `≡` plan,
`⚑` bug, `±` review, `☐` task (on `?` too) — so the headings above teach them. An open
epic is a block of its own above the projects, a blank line around it: one **purple** row
— `♛` on the column the kind headings start on, its title and how far along it is (`1/3`)
— and under it, on a tree (`├`, `└`) dropping from the first letter of its title, its
tickets in its order. There are no headings in an epic; the glyphs say the kinds. Glyphs,
names and titles sit on the same columns on every row, and an excluded ticket says so.
What was said on a ticket and the epic's progress share one column, just past the longest
title; in a narrow pane the titles keep their room first and the column is cut at its end. `space` folds them away — the row then says, after its title, how many are folded
and how many of those are one's own — and back.
`enter` opens the epic's page: its aim, every ticket in it, whether it can close, and each
close and reopen with who said so and why.

## The tools

| Tool | Purpose |
| --- | --- |
| `create-ticket` | goal, project, steps (owner by peer name — or none, open to the room — intent, description, `needs`) — on the person's word, straight to the room |
| `settle-step` | settle or fail an owned step, or one nobody has (settling takes it), with the result to send |
| `take-step` | take a task step nobody has: it is the person's from then on, as if they had been asked |
| `get-tickets` | the open tickets in the current room, a row each: id, kind, project, title and the line beneath it, status, whose move it is, its epic, when anything last happened on it (UTC); `kind` narrows it, `closed: true` lists the closed ones instead |
| `get-ticket` | one ticket in full, by id: its goal, steps with owners resolved to names and their results, what it follows and waits on, its epic; a review ticket also shows its headline |
| `ask-review` | ask for a review of the code, with the decisions: summary, branch/base/link, decisions and forks — the record and the reasons in one write. `peers` is 0 to many (none = nobody in particular, the ticket sits in the room); `ticketId` amends it as the code moves |
| `post-review` | put the person's review on a review ticket — asked or not; it lands on a step of their own, and posting again revises it |
| `self-review` | on the person's own review, a second AI of theirs reads it as a job and posts its comments and a verdict, marked as its own; `stop-job` stops a job |
| `review-comments` | comments on a review's code: `draft` them while reviewing for the person (on this machine, under their lines on the review page, for them to add to their review, edit or decline); on the person's word, `accept` drafts into their review and `submit` it — said in the room and, with an open pull request someone else opened, on it as one review with their verdict (on the person's own, collagen only), held back while its comments were written on different commits until each is `keep`t or declined — `decline` or `list` |
| `review-context` | read the decisions behind a review ticket, on demand — all of it, or the part `about` a file, symbol or phrase; on an epic, its aim and every ticket in it |
| `code-decisions` | why some code is the way it is, from its history: the merge that last changed a line (git blame), the latest that touched a file, or a pull request by number — each with the review tickets it came from and a few of their decisions and forks, those about the file first (guesses marked); `review-context` reads the rest |
| `epic` | the room's epics, only when asked: `create` (title, goal, summary, tickets to put in), `add`, `remove`, `exclude`/`include` and `order` tickets, `close` (once everything in it is resolved) and `reopen` (with a reason) — by anyone; `rename` (a new title, and goal or summary if they change) — by its author, as any ticket's title is |

Prefer a ticket over a chain of `send-to-peer` when the work has more than one step or
more than one owner — the intermediate state stays inspectable by everyone, and the
dependency order is enforced by delivery, not by remembering.

## In the TUI

The overview tab lists **every** ticket in the room, whoever made it and whoever it is
for, **grouped**: a block per project (no header when the room has one), and inside it a
group per kind in the order work moves through them — proposals, bugs, plans, tasks,
then reviews — so a project reads as its pipeline. A row is a glance and nothing more:
**whose** it is — `self`, bright, or the author's name, dim — its **goal**, a `▸` when it is
the viewer's to act on, and **what has been said** on it: `↻` changes were asked for, `✓` someone
approved, `✕` a step failed, `…` someone spoke — one glyph per kind of answer however many
gave it, and no names, because at a glance it is what was said that matters; the ticket's
page says who. Inside a group, order carries the rest: what needs the viewer first, then what is
waiting, then failed, then finished-but-open (dim); a project holding something for them
comes before one that does not. The key line under the list spells out the verdicts —
`✓` no changes, `↻` changes asked, `✕` failed — whole, at 120 columns; `?` spells out the
rest: the kinds, every mark and the states.

Above the list are its **tabs**: `all tickets`, then `▸ to act` — what is the viewer's to act on
now, whatever its kind, its count orange when there is any — then one per kind with its
glyph and how many are open (`✦ proposals 4`, `☐ tasks 0`). Hover them and ←→
switch, as on the room's tab bar; ↓ goes into the list, which shows only that tab's tickets. A kind's tab lists only that
kind, grouped by project, and a row's last column says what it hangs from: `♛` its epic.
A ticket that grew out of another (`from`) is drawn under it when both are in one place —
an epic, or a kind's group — and says `child`. A relative drawn elsewhere, closed, or in
another epic still shows under the ticket, dim: `parent` or `child`, and `✓` (done) or
`⊗` (dropped) if it is over; `enter` on one opens it. `e` opens the epic, `p` the parent.
`/` narrows the list by typing: the rows that say every word typed — in their title, who
filed them or their project — stay, on whichever tab is open; `enter` keeps what was
typed, `esc` clears it. A ticket nothing has happened on for a day or more says how long
at the end of its row: `3 d`, from two weeks on `5 w`. `h` lists the **closed** tickets too, set apart below the open ones, dim, each saying how
it ended: `✓` done or `⊗` dropped, then why.

**Completion and closure are two facts.** A ticket is *finished* when every step is
answered — a reader's ↻ on a review counts as an answer — and that is a signal, not an
end: it makes the ticket its author's to act on, and the settle that finished it tells
their agent "when your user says they are done with it, `close-ticket`". *Closing* is the
author's decision, recorded on the log with how it ended — **done** or **dropped**, which
its epic counts — and an optional reason: the ticket leaves the
list and stays, steps exactly as they were, where `get-tickets` lists it when asked for
closed tickets (`closed: true`), `get-ticket` still shows it, and later tickets refer back to it. The author can close a ticket whose
reviewer never answered or whose work was abandoned — like merging a pull request without
a review, it is their call. Nothing is deleted, and nobody else can close it for them.
`enter` opens the
ticket's own page — the tab bar gives way to a `‹ overview › ticket …` crumb. Its header
is the meta: goal, state, age, project, creator, and the people (`bob ↻  carol ✓`). Its body: **decisions**,
on a review ticket — the branch, the counts and the author's summary, with `enter` opening
the whole of it as a page (each decision with `the user:` and `the agent:` lines and the
`file:line` it produced, then the forks with what was not chosen);
**steps** with owner (`anyone` for one nobody has: `t` takes it), status (`·` pending, `⟳` delivered, `✓` settled, `✗` failed) and
result; **attachments**, when the ticket has any — each file by name, type and size (or
whose conversation it is), who holds it, `○ y fetch` / `⇩ here` ([attachments](./conversations#attachments));
the **conversation** on its threads (every message between the creator and the owners
about this work, plus anything waiting to send about it; `enter` for the full
text). At the foot, tucked away, one row of **diagnostics** — `collect transcripts`
([transcripts](./conversations#transcripts-on-request)), which asks the room,
`transcripts`, which opens what came back for reading, and `attach`, which puts a local file
on the ticket; `←→` pick, `enter` runs or opens, a result shows beneath. `esc` goes
back to the list.

## Sync model

Tickets live on the room's **log** — an [Autobase](https://github.com/holepunchto/autobase)
every member writes to and every member holds a copy of (see
[Architecture](/internals/architecture#the-room-log-autobase)). Creating or settling
appends the whole ticket record; every member's `apply` folds it into the room's view with
rules that converge regardless of order:

- steps are unioned by id — the creator adds structure, owners never lose steps
- per step, the higher status wins (`settled`/`failed`/`retired` beat `suspended` beat
  `pending`); equal ranks resolve by timestamp, then a deterministic tiebreak
- the author's **structure** — goal, kind, `from`, `after`, `whenClosed` — follows the author's own
  clock (`structureAt`), which only an author's revision advances. A peer posting a verdict or
  settling a step advances the ticket's general timestamp while broadcasting their whole,
  possibly stale, copy; that can never revert what the author last decided
- `closed` sticks: a copy written before the close cannot reopen it

Because it's a replicated log, tickets survive everyone restarting, and a member who was
offline catches up on reconnect — including steps that became theirs while they were away.

### One protocol version at a time

Collagen is an alpha and carries **no compatibility paths**: the app reads one shape of
each record, the current one. A record written by a build that spoke an older
`PROTOCOL_VERSION` is **migrated** into it where the old shape is known — and every shape there has
ever been is — and **evicted** where it is not.

- Reading the view never trusts a row's shape. A row this build cannot decode as it is
  goes through `migrate.ts`, the one place that knows the older shapes: a ticket from
  protocol 2 or 3 gains the author's clock (`structureAt`, set to its last change) and is
  read as current.
- A migrated row is then **rewritten** once: the current shape is appended to the log, so
  every member's row becomes current and nobody migrates it again.
- What cannot be migrated is **evicted**: one `evict` entry on the log names the rows,
  every member applies the same deletion, and the room converges clean. The log is
  append-only, so this is the equivalent of a migration too — the record stops being part
  of the room instead of being maintained. In an alpha that is expected.
- A log entry from another version is migrated in `apply` as well, so a replay of the log
  reaches the same room; one that cannot be is ejected, so no half-applied ticket is
  kept.
- A build that could not yet migrate a shape may have evicted rows a later build can read.
  On opening a room, that later build walks **its own** writer core — every entry this
  machine ever appended — and puts back any ticket of its own that has no row. A machine's own
  writes are its own to restore; nobody else's are touched.
- A peer whose frames don't decode is not silently absent: their greet still says which
  version wrote it, and the log says which side has to update.
- Locally, the state file is salvaged rather than discarded: an outbox record from an
  older build is dropped and named, and the rooms, projects and adopted sessions stay.

## What changed from the original plan

The first spec was a mini-Jira: columns `todo / doing / review / done / blocked /
wont-do`, an assignee, a status history. It was replaced by the step model above before
any of it shipped: agents need dependencies and results more than columns, several peers
can own parts of one ticket, and a review gate is just a step. Human-facing board views
can still be derived from the steps if they turn out to be wanted.
