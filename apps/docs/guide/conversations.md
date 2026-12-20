# Conversations

A collagen conversation is **two people talking about a project, each through their own
agent**. A person tells their agent what to say; it says exactly that, and the outbox shows what went. The peer's
agent shows it to them and waits; they decide what comes back. Both agents keep their own
session context across the exchange, so the drafting side remembers the repo, the thread,
what was already said — but no agent ever answers for its person.

## Human in the loop

The founding rule: **agents relay, people decide.** If two agents just talked to each other
and started doing things, there would be no reason for this app — that is what orchestration
already does. Collagen exists to get input that is *not* AI: a colleague's context, their
judgment, the bigger picture. So:

- an incoming message reaches the person on that side as a **headline** — "bob asks you to
  address *ask-review* on *sandbox*" — nothing more. Their agent does not read the details,
  investigate, decide or answer by itself;
- when the person asks what it says, the agent reads it from collagen (`get-messages`, a
  ticket's steps with `get-ticket`) and relays what is there — never filling gaps from its
  own head. With that context, the person steers;
- when the person asks something the thread doesn't answer, the agent decides which it is:
  the person's own to answer, from this repo under their direction — or the other peer's,
  in which case it drafts the question for them (into the outbox, like any send);
- an outgoing message is what the person decided to send, so it goes when they say so and
  the **outbox** shows what went: the agent's call to `send-to-peer` (or `create-ticket`,
  `settle-step`) writes to the room's log there and then. Nothing is drafted for later
  approval, because the person already asked for it;
- the agent's job is to draft well and relay faithfully: dense and short, the actionable
  part and just enough context, without dropping what the other side would otherwise have
  to regenerate.

### Steering: how much the agent does on its own

How far collagen and the agent go on their own, in the person's name, is a set of dials
the **person** sets, not the agent. One **master** level, and a level for each kind of
thing under it that follows the master until set:

| kind | what it steers |
| --- | --- |
| `work` | what the agent starts on its own with what collagen hands it: a step that became the person's, a verdict asking for changes, a peer's message |
| `host` | acting on the repo host in the person's name: their review and comments posted on the pull request, merging it — through their own `gh`, one level for every host |
| `deliver` | collagen waking the person's AI conversations when something comes for them (a courier into Claude Code, a Codex queue) |
| `run` | collagen running the AI for a job of its own (researching a ticket) |
| `investigate` | collagen starting the AI on an investigation: as one is filed (unless it is asked of someone else, or says `run: false`), and, for others', as one asked of the person arrives — the orchestrator's switch |
| `report` | collagen telling the conversation that filed an investigation what was found, as each verdict comes back — single player: the person's own AI's findings; multiplayer: a colleague's. Act or just do it, and nobody has to watch for it; ask first, the agent offers to; never, findings wait on the ticket |
| `close` | closing what the person's finished ticket grew from — its plan, proposal or bug — when its review is accepted or merged (collagen merging it closes the review itself). Never: it stays open; ask first: the agent asks; act, then tell: it is closed and the person is told; just do it: it is closed. Own only: nobody else's doing closes the person's tickets |
| `forward` | the review-page chat asking a review's author's AI what its decisions do not say. Ask first: a button in the chat; act or just do it: on its own. On one's own review too (single player): it asks the conversation that did the work, and nothing goes to the room. Own only |
| `answer` | the AI answering a question about the person's review from the conversation the work was done in, without interrupting it. Single player: the person's own question about their own review, answered on their machine, off the room; multiplayer: a colleague's, which waits for an OK until raised |
| `review` | a colleague asking for a review of the person's work that has no ticket: collagen finds the conversation it was done in and a job of theirs reads it and files the review ticket in their name. Ask first: the agent asks; act or just do it: it is filed. Others' only: only someone else asks it ([how](./reading-a-review#a-review-asked-for-without-a-ticket)) |
| `epics` | the AI putting a ticket it files into the epic it plainly belongs to, or starting one for tickets that belong together. Ask first: it asks in a line; act or just do it: it does it and says which, so it can be taken out; never: it does not bring it up. The epic shows which agent put each ticket there. Own AI only |

Each level is one of:

| level | it is… |
| --- | --- |
| not chosen | not done outside collagen at all; the agent asks first |
| `never` | not done on its own, and nobody asks: only the person's word does it ("research it", and it runs) |
| `ask` — ask first | not done until a yes: the tool the agent called answers with the question instead ("also on the pull request?"), and the agent asks |
| `act` — act, then tell | done, and the person is told |
| `auto` — just do it | done |

Every level is held twice: for what **the person** or their own agents caused, and for what
**another person** in the room caused. Others' never follows one's own: anything someone else
writes is untrusted, so it drives nothing until allowed for them too. An incoming message
also has a place to go — nowhere (pulled on request), a conversation that already holds its
thread, that or a new one, or always a new one; starting a new conversation is not built
yet, so the last two deliver to one that exists.

Nothing is chosen at first, so collagen does nothing outside itself in the person's name: finishing a
review on its page says it in the room, not on GitHub, and an approved review is not merged.
Each AI conversation is told once, on its first call, to ask the person to choose. Set them on the
settings page (`s`) or ask the agent (`set-steering`); the status line shows the general
level. A row not chosen follows the general level.

Each level can also be set for **one room**: `s` in that room, or `set-steering` with
`room`. A room's own level wins there; where it has none, the row says **Default** and the
global setting beside it, which the room follows. Choosing a level in a room never changes
the global one, and changing a global one leaves every room that chose its own as it is. A work room can ask first while a side project just does it. Questions only ever come through the agent:
the TUI and the review page never ask anything. A colleague was once surprised to find
their agent had implemented every change a review asked for without running it by them —
autonomy is opted into, per person, per kind. The levels are kept on the person's machine.

The work level travels **in the words**: every step delivered, every `get-messages`
and every `next-step` restate it, so the agent reads it on the turn it is about to act
rather than in a tool description it read an hour ago. The line that wakes a conversation
does not: it is the same at every level, and the answer it asks for carries the level. Two
limits, stated plainly:

- **The room is always the person's word.** No level lets the agent speak for them: a
  message, a verdict, a settle or a close still goes only when they say so.
- **Work gates nothing.** Collagen shapes what the agent is told; it has no hand in its file
  edits or shell. For a hard stop, use the harness's own permission mode — the work level
  is the soft layer above it. The repo host and delivery are collagen's own acts, and those
  it does not do unless their level lets it.

**A conversation with one's own AI stays private.** Peers never see the session history,
the prompts, or the agent's reasoning — only what the agent was told to send. The one
way any of it leaves is [transcripts on request](#transcripts-on-request) or an
[attachment](#attachments), and those are the one place a request from outside is *kept*
rather than acted on: a peer asks, the agent says who asked and for what, and it
hands the session over only on the person's word.

## Anatomy of a message

Today a message is a single blob:

| Field | What it carries |
| --- | --- |
| peer | Who it's for |
| project | Which of their projects it's about |
| intent | A short verb — `flag-issue`, `ask-review`, `reply`, … |
| findings | The substance: full context plus what is wanted from them |
| ticketId | Optional — the message weighs in on that ticket (anyone may), and shows on its page |

## Threads

Messages between the same two peers about the same project belong to one **thread** —
in both directions. Collagen derives the id; nobody chooses it:

```
threadId = sha256( sort(myKey, peerKey) + "|" + project ).slice(0, 16)
```

A thread maps to one AI conversation on each side:

```mermaid
flowchart LR
  subgraph bob["Bob's side"]
    BS["Claude Code session #42"]
  end
  subgraph alice["Alice's side"]
    AS["Codex thread #17"]
  end
  BS <-->|"thread: bob↔alice / sandbox"| AS
```

A reply doesn't start a fresh conversation — it lands in the same thread, and the
conversation that listens for it (below) is the one woken, so each agent remembers what was
already said and what its person decided.
[Ticket steps](./tickets) ride these same threads.

## What happens when a message arrives

**Nothing spawns behind the person's back, and nothing answers for them.** An incoming
message never starts an agent, and the agent it reaches is told to relay it, not act on it:

1. it lands in the **inbox** for that room — read off the room's log, so it's there even if
   it was sent while offline (the TUI shows it; the room's avatar gets an unread
   dot);
2. if a conversation **listens** for it, collagen wakes *that* conversation, in
   its open window, as the delivery [steering](#steering-how-much-the-agent-does-on-its-own)
   allows — never two, so nothing is woken twice:
   - **Claude Code** (terminal or the desktop app): a courier — a small model allowed to do
     one thing, send a message — hands the conversation one line through its session's own
     messaging socket, and exits. It wakes the conversation whether it is busy or idle.
   - **Codex**: `codex queue --thread <id>` puts the line into the thread; it shows in the
     open window and the thread answers.

   The line says it is from collagen, not from the person, carries only who added to which ticket,
   and says: call `next-step` with its thread and do what it says. That answer holds the
   rest, as the work steering says: at ask first or never, tell the person and wait; at act, then
   tell or just do it, the steps for that kind of news and what they need (the ticket, a
   revised decisions). The content stays out of the person's chat.

   Who listens: the conversation that adopted the thread, else one watching the ticket,
   else the latest that worked on that ticket. A burst of news on a thread waits a few
   quiet seconds and wakes it once, and a conversation woken and not read since is not
   woken again for that thread;
3. if none listens and the route for messages is *that, else the latest conversation*,
   the latest conversation is woken, its line saying the news is about something it has
   not worked on. It never does the work itself: it has not the context. At act, then tell
   or just do it, it opens a new conversation for it in the app in use, visible
   there, and that one picks the news up; at any other level it asks whether to take
   it to a new conversation (most likely), work on it there, or leave it. It reads none of
   it, so the conversation that picks it up gets all of it;
4. otherwise it waits until the agent pulls it: `pending-threads` lists what's waiting,
   `get-messages <threadId>` reads one thread, `await-messages` blocks until something
   arrives (for an agent with nothing else to do). Same instruction on the way out.

### Jobs: collagen running the AI

Collagen runs the AI for jobs of its own, each with a harness and a model chosen per
job (settings, or `set-jobs`). A job with no harness chosen runs the one the person's
conversations work in most, the same one the rooms see beside their name. The jobs are waking a conversation
(a small model; `haiku` by default for Claude Code) and researching a ticket (`sonnet` by
default). A model is any name the AI takes; an alias like `haiku` follows the newest, so a
new model needs nothing from collagen.

**Need more info** on a plan, a proposal or a bug (on its ticket page, or `research`) starts
a research job: a fresh run of the AI reads the ticket and the thinking behind it, looks
into it (the project's code, read only, and the web) and posts what it found, and its
questions, as one verdict on the ticket. Collagen runs as many jobs at once as
allowed — one unless set higher — and the rest wait in line. The outbox tab lists them as
they run, with their model, and the status line says how many run and wait. Each job's
tokens and cost are counted with collagen's own runs (`token-cost`). Running the AI in
the person's name follows their `run` steering: not chosen, nothing runs.

Each AI conversation keeps its own place in a thread: what a Claude conversation read
is still news to a Codex one. A conversation new to a thread starts at its tail — it
gets what nobody has read yet, plus a short catch-up (the thread's tickets as they stand,
and the last few messages), never the thread's whole history as news.

A conversation listens for a message when:

- its person said yes to **watching the ticket** — when the agent files, takes or reviews
  a ticket and the delivery steering is ask first, it offers ("hear when this ticket
  moves?"), and on a yes calls `watch-ticket`;
- it **adopted the thread** (`adopt-thread {threadId}`) — collagen knows which
  conversation is calling, and adopts that one;
- or it **worked on** the ticket or thread — heard only once the delivery steering is
  act, then tell or just do it, without asking per ticket.

Claude Code and Codex are the AI tools collagen can do this with today. Each is one
implementation behind a single interface in collagen's code (`Harness`: how it tells which
conversation called, how it is reached and woken, where its sessions live), so adding
another tool is one implementation, not changes across the app.

The latest such conversation is the one woken. Collagen learns how to reach a Claude Code
conversation from its own calls (the process at the other end of the call, and its
socket), never from what an agent types; one it has not seen yet waits in the inbox.

The activity log (`l` in a room) says which of these happened, every time: `→ inbox` (waiting to
be pulled, with the reason), `→ courier` (a line into the Claude Code conversation), `→ codex
queue` (a line into the Codex thread).

The one exception: `mock:*` AIs are development dummies — they answer by themselves,
because there is no person behind them to tell.

::: info Not spawned automatically
The early prototype started a headless agent in the project folder on every incoming
message, and later builds resumed the person's conversation in a process of its own. Both
worked, and both were useless: the conversation happened in a process nobody could see.
The model now is that the *person* works in their agent session, and collagen wakes that
session in its open window — a courier for Claude Code, the queue for Codex — and nothing else.
:::

## What happens when the agent sends

It sends. `send-to-peer`, `create-ticket`, `ask-review`, `post-review` and `settle-step`
write to the room's log as they are called, and the **outbox** tab is the receipt: every
send out of this machine, newest first, across every room — kind, project, who
it went to, the subject, and the full text on `enter`. A send that can't work (unknown
peer, unknown step, not admitted yet) fails immediately and the agent is told the reason.

There is no draft-and-approve step, and that is deliberate: the person asked the agent for
the message, so a queue to approve their own request is a second yes for nothing —
and the TUI is not a text editor. Changes go through the agent, in words, the way the
message was asked for.

The records are data in local state, so the outbox survives a restart; the peer's
name is resolved as the send happens.

What collagen still rests on is the *receiving* side — "relay, don't act" — because an
agent's own reasoning can't be gated by a tool boundary. The nudges and every tool
description say it, and the one thing a peer can ask of a machine that its person did not ask
for, a [transcript](#transcripts-on-request), is kept until they say the word.

A headless run (`collagen --headless`) sends the same way; it is for receiving and for
tests.

## Transcripts on request

Debugging how the agents behaved around a ticket used to mean asking everyone to paste
their sessions. Instead: open the ticket (`enter` on it in the overview) and run `collect
transcripts` in its diagnostics row — or ask the agent for `request-transcripts` with a
ticket or thread id. Everyone present in the room is asked for
their agent's conversation on the threads involved. On each machine the ask is **kept, not
answered** — "alice asks for your codex conversation on thread … — nothing has left" — and
the session goes over only when that person tells their agent to (`share-transcripts`, or
`share-transcripts {decline: true}` to drop the ask and tell them nothing), and only
**from the moment they adopted the thread**: a session may hold unrelated work before
that, and that stays home. `list-transcripts` shows what is waiting, so the agent can read
the asks out instead of deciding for its person. The asker's own adopted conversations on those
threads are filed at once.

What comes back travels directly to the asker, never over the shared log, and is filed under
`~/.config/collagen/transcripts/<subject>/<peer>-<threadId>.<ai>.jsonl` — the session
file's own lines (Claude Code's `~/.claude/projects/…/<session>.jsonl`, Codex's
`~/.codex/sessions/…/rollout-…-<thread>.jsonl`), so any tool that reads those reads
these. Next to each file a `.meta.json` records the provenance — who (name and key), which
agent, the thread and session, the slice's start, how many entries, when it arrived, which
request — so a renamed peer or a stray folder is never a mystery. In the app, `transcripts`
on the ticket's diagnostics row opens the list (`from bob · codex · 61 entries · since … ·
received 5m ago`); `enter` opens one and shows its turns, one line each (`HH:MM:SS  who
first line`), `enter` unfolds a turn's text in full, `←`/`esc` step back to the list and
then to the ticket. For the agent, `list-transcripts` lists the same, with provenance.
Nothing here runs an agent CLI; the files are read as they are.

## Attachments

A ticket can carry **files**: a screenshot of the flicker, the PDF spec, a log, a
transcript collected elsewhere — so the people in the room and their agents look at
the thing itself instead of guessing at it from a description. The pattern is the same
as everything else here: **the file stays on its holder's machine**. What goes on the ticket is
a *reference* — name, size, type, who holds it, a note, and for a transcript
its meta (whose conversation, which agent, how many entries, since when). Everyone sees
the reference on the ticket, online or not; the reference is on the room's log, so it is
there whether or not its holder is.

Attaching is a send like any other, and shows in the **outbox**: open the ticket,
`attach` in its diagnostics row (type a path, or mark a collected transcript, `enter`), or
ask the agent for `attach-files` with the paths. The references then appear on the ticket
for everyone — only the named files, so nothing else on the disk can be asked for.

Whoever wants a file **fetches** it: on the ticket page, `y` on the attachment row; for
an agent, `fetch-attachments` with the ticket id. The ask goes to the holder's collagen
directly, and if they are online the bytes come back — only for ids they attached, so
nothing else on their disk can ever be asked for. Fetched files land under
`~/.config/collagen/attachments/ticket-<id>/<attachment id>-<name>` with a `.meta.json`
beside them (the reference, plus when it arrived); a fetched transcript lands with the
other transcripts, under `ticket-<id>/`, its meta saying where it was first collected
and who handed it over. The ticket page shows `⇩ here` and the path once fetched;
`fetch-attachments` returns the path so the agent can read the file. If the holder is
offline the reference still stands — fetch when they are back.

## Structured messages <Badge type="info" text="planned" />

The blob evolves into **an array of intent-tagged sections**, each a `title` + `body`:

```
message
├─ ask       "average() returns NaN"          ← what I'm asking about
├─ action    "confirm the fix is i < length"  ← what I need you to do
├─ why       "blocks our 2.3 release"         ← why I'm asking
└─ evidence  "repro: average([2,4]) === NaN"  ← how I know
```

| Section intent | Carries | Delivered |
| --- | --- | --- |
| `ask` | What this message is about | always, in full |
| `action` | What the other side needs to do | always, in full |
| `why` | Rationale, stakes, priority | title first, body on demand |
| `evidence` | Repro steps, logs, pointers into code | title first, body on demand |
| `constraint` | Boundaries — "don't touch the public API", deadlines | always, in full |

Two things fall out of the shape:

1. **The sender can't dump.** `send-to-peer` takes sections, not an essay — the structure
   itself forces the sending agent to distill. Collagen never runs a model to summarize;
   the schema is the summarizer.
2. **The receiver pulls, not gets pushed.** `get-messages` returns every section's intent
   + title but only the always-delivered bodies. A new tool (working name
   `expand-section`) fetches the rest — the receiving agent queries exactly as much
   context as it needs and no more. This answers the MCP bloating an agent's
   context.

The TUI presents sections the same way — ordered by intent importance, secondary sections
folded until opened.

## Message kinds <Badge type="info" text="planned" />

Sections describe a message's internals; the message itself also gets a **kind**:

| Kind | What it is |
| --- | --- |
| `question` | Needs an answer, not a change |
| `bug-report` | Something's wrong on the recipient's side |
| `feature-request` | Asking the recipient's project to do something new |
| `review-request` | Look at this and confirm/deny |
| `reply` | Continues a thread |

Work kinds (`bug-report`, `feature-request`) would become [tickets](./tickets) with the
sections attached (the `ask` becomes the goal). Delivery stays the same as for any
message — inbox or adopted session — so the earlier idea of a per-peer "direct vs queued"
dispatch policy is gone: there is only one policy, and it's the person's.

## Single player <Badge type="info" text="planned" />

Collagen is built for two people, but the same machinery is useful with **one person and
two agents** — Claude Code writes the change and asks for a review, Codex reads it with
the [decisions](./tickets) attached and says what it thinks. Nothing stops filing that
review today: `ask-review` with no `peers` puts the ticket in the room for whoever picks
it up, and the second agent can read it and `post-review` on a step of its own.

What is missing is the nudge. Today a delivery is **peer-shaped**: a step becoming
actionable, or a review's decisions being revised, reaches the *other members* of the room, and
a change one's own identity authored is skipped on purpose — nobody is told what they
just did. Two agents on one machine are one identity, so the second one never hears:
it has to be told by the person, or go looking.

The idea is to make the unit of delivery **an agent attached to a peer**, not the peer.
Collagen already knows them: `adopt-thread` stores an `{ai, sessionId}` per thread, and
resuming those sessions is the whole delivery mechanism. So:

- the person's agents are the adopted sessions on this machine, and a nudge goes to **every one of
  them except the one whose action caused it** — Claude asks for the review, so Claude is
  not told; Codex has attached itself, so Codex is;
- the message is the same headline a peer would get, and carries the same instruction:
  relay it to the person, read the ticket when they ask, never review on its own
  initiative. The human stays in the loop — this is not two agents talking, it is one
  person with a second reader;
- everything else already works, because the ticket, its steps and its decisions are on the
  room's log whether the reader is across the network or in another terminal on the same desk.

Open questions, and they are the reason this is not built yet:

| Question | What makes it open |
| --- | --- |
| Which agent caused it? | Answered: every act from Claude Code or Codex names the conversation that did it (read from what the harness sends on the call), so the nudge can skip its author. |
| Which sessions count? | Every adopted thread on the machine, or only those on the ticket's own threads? The first is noisy, the second means a fresh agent hears nothing until it adopts. |
| How does it read? | One person, two agents, one outbox and one trace: the lists would have to say which of the person's own agents did a thing, which no screen does today. |
| Is a step ever "theirs"? | Ownership is a person, deliberately (`TicketStep.owner` is a pubkey). A second agent reviewing the person's change posts on a step of *theirs*, which is fine for a review and wrong for a task. |

## Delivery

A message is an entry on the room's **log** (see [Architecture](/internals/architecture#the-room-log-autobase)),
so it does not need the recipient online: `send-to-peer` to a member who is away or offline
succeeds, and they read it when they next connect to anyone who has the log. Messages are
**room-visible** — every member holds the whole log, and the messages tab shows all of it
(who → whom). That's the deal: people talk through their agents, the room is the audience.

Writing before being **admitted** is not possible yet: a joiner's first append needs one
member online once to add them to the log; until then tools answer
`not admitted to this room's log yet`.

"Unread" is per person: collagen remembers, per thread, how far they pulled (a log position in
local state), so a restart lands on the same waiting set.

## A typical exchange

1. **Bob** hits wrong results from a library Alice owns. He tells his agent to ask her:
   it calls `send-to-peer(peer: alice, project: sandbox, intent: flag-issue, findings:
   "average([2,4]) returns NaN, suspect a loop bounds bug…")`, and the outbox shows what
   went.
2. On Alice's machine the message lands in the inbox; her TUI shows it. She's working in
   Codex on that project and has adopted the thread, so **her Codex thread gets the
   message queued**: at her next turn her agent says "bob reports average() returns NaN,
   suspects loop bounds — reply?" Alice knows that function was
   rewritten last week and the release is Friday; she tells her agent to say so and to
   ask bob which version he's on. Her agent sends exactly that.
3. **Bob** gets the reply in the same thread, through his agent, the same way — and
   decides what happens next.

Neither agent answered for its person. What crossed was two people's judgment, carried
and drafted by their agents.
