# Status & roadmap

A living snapshot of what works, what's in flight, and what's next. Update this as we go —
it's the "where did we leave off" page.

_Last updated: 2026-09-14._

## Working today

- **P2P core (`packages/p2p`)** — one Hyperswarm per identity (`Swarm`), rooms as topics;
  per room an **Autobase log** with a Hyperbee view (`RoomLog`) holding messages, tickets,
  the name and membership, replicated over the same connections via Corestore. Presence
  and remote-control stay ephemeral frames on a Protomux channel. Periodic discovery
  refresh, a swarm health line, self-healing when peers are known but none connect.
- **Rooms are conversations** — a room's log is encrypted, readable by its members only;
  an invite (`c`, or `invite-to-room`) lets one person in, once, within a week, and a
  room from before encryption moves to an encrypted log on its own. The room's name is
  shared state (last-writer-wins). You are in every room you
  joined at once and look at one; elsewhere you're `away`. Live create / join / switch /
  leave, from the TUI (rooms rail) or the agent's tools. Peers announce their protocol
  version; a mismatch is flagged next to the peer and in `list-room`.
- **Human in the loop** — the founding rule, and it is about *who decides*, not about
  clicking yes. An agent acts only when its person asks: every tool says so, incoming
  messages are relayed and never answered on the agent's own initiative, and a step is
  settled because the person said it was done. What an agent sends goes out at once and is
  recorded in the **outbox** (`Outbox` service, `sent` in local state, newest first, the
  full text on `enter`) — approving your own request was theatre, and a thing that "exists
  but is not quite sent" was a state nobody wanted to reason about. `Dispatch` is still
  the single writer: everything reaching a room's log on an agent's behalf goes through it.
- **Which agent did it** — a review, a settle, a filing or amendment and a message carry
  the agent that made it (`agent`: Claude Code, Codex …, from the MCP connection's
  `clientInfo`, `lib/agents`; a script run through `execute` too) beside the person it
  acted for — with the model and effort of the turn that made the call, as the call says
  them: Codex in its `_meta` (`x-codex-turn-metadata`), Claude Code by the call's id
  (`claudecode/toolUseId`) on its session log's entry. Never guessed: a call that says
  neither names the agent alone. `Claude Code (Opus 5.5, high effort)`. The person still owns the step; the agent is attribution. Shown as
  `via Codex` on the ticket page, its steps, the row's `self ✓`, the review page,
  messages and the outbox; agents read
  `Juicy's Codex` in get-tickets, review-context and every delivery. Protocol 11: an
  older build would drop the field from a ticket it re-shares. The **conversation** that
  did it travels beside the agent (`conversation: {ai, id}`): the Codex thread from the
  call's `_meta.threadId`, the Claude Code session from the `sessionId` on the log entry
  that holds the call (a subagent's names its parent session). Agents read it in
  get-ticket and get-messages; people see the label only. Each conversation's threads and
  tickets are remembered on this machine (`worked` in local state) — remembered, never a
  reason to deliver anything. `adopt-thread` adopts the calling conversation, and refuses
  an id that is not it.
- **Ticket page + diagnostics registry** — `enter` on a ticket opens it: steps, the
  conversation on its threads, and the diagnostics that apply. Diagnostics are one file
  each in `src/diagnostics/`; the MCP server and the ticket page both read the registry.
- **Transcripts on request** — the ticket page's diagnostics / `request-transcripts` asks everyone present
  for their agent's conversation on the ticket's threads. On each machine the ask is kept,
  not answered — a session is the one thing its person never asked to send — and
  `share-transcripts` hands it over when they say so, sliced from the moment they adopted
  the thread, sent directly (never on the log) and filed under
  `~/.config/collagen/transcripts/`. Session files are read as
  they are (Claude Code and Codex layouts; `CLAUDE_CONFIG_DIR` / `CODEX_HOME` honoured);
  no CLI runs.
- **Attachments** — files on a ticket by reference: `attach-files` puts the record
  (name, size, type, holder, note; transcript meta when it is one) on the log at once and
  the file stays home. `y` on the ticket page / `fetch-attachments` asks the
  holder directly; bytes come only while they are online and only for ids they attached,
  filed under `~/.config/collagen/attachments/` (transcripts with the transcripts).
- **Review tickets** — the decisions travel with the code, addressed to 0 to many people:
  `ask-review` brings the branch and
  link (read from the project's own `.git` when omitted), the decisions behind the change
  with how the person steered each one *and* the agent's own reason, and every fork in the
  road with the `file:line` it produced. Refused when the decisions are missing. The record goes
  on the log beside the ticket (its author is its only writer; `ticketId` amends it), and
  the reviewer's agent reads it on demand — `review-context`, whole or `about` one file —
  never poured into a listing. The ticket page shows a `decisions` section; `enter` opens all
  of it. `peers` is 0 to many: each asked peer gets a
  review step, and with nobody asked the ticket simply sits in the room with the decisions on it
  (works with two of your own agents, no second person needed). Reviews are **posted**
  (`post-review`), landing on a step of their reader's own — asked or not, a second and a
  third can review the same change, and nothing is ever claimed or closed to the rest of
  the room. The author's own step finishes the ticket. Amending the decisions tells every reader
  the code moved.
- **Messaging** — `send-to-peer` appends to the room's log in the thread between two peers
  about one project; the recipient may be offline and reads it when back. Room-visible.
  Unread is a per-thread cursor in local state. **Nothing spawns behind your back**: a real AI is never cold-started by an
  incoming message; it waits in the inbox (`pending-threads`, `get-messages`,
  `await-messages`) or — once you `adopt-thread` — resumes *your own* conversation in
  your harness (`claude -p --resume`, `codex queue`). Verified live in both harnesses,
  cross-machine, cross-NAT.
- **Tickets (data layer)** — a shared record: goal + steps with owners, `needs`
  dependencies, status and results. On the room log, merged deterministically in `apply`,
  so they survive every restart and reach offline members. `create-ticket` / `settle-step` / `get-tickets`. A step that
  becomes actionable is delivered to its owner on the same thread messages use. Anyone may
  weigh in (`send-to-peer … ticketId`); everyone the ticket concerns — creator, owners,
  whoever weighed in — hears when a step settles or someone weighs in (`ticket-update`
  on the thread their agent knows it by). The overview lists tickets by what they want from
  you (needs you · waiting on … · done) with who was asked and who answered.
  A task's step may name nobody: delivered to no one, waiting on `anyone`, taken by
  whoever picks it up (`t` on the ticket page, `take-step`). Protocol 12: an older build
  cannot read a step with no owner.
- **MCP server** — `effect/ai` `McpServer` over Streamable HTTP, per-profile
  port. Tools for the room, messages, tickets, settings (projects, ai, name, room name,
  room membership) and a CallScript `execute` engine. Auto-registered in `~/.claude.json`
  and `~/.codex/config.toml`.
- **Mocked agents** — `mock:claude-code` / `mock:codex` let an LLM-less machine be a
  full peer; `drive-peer` (dev builds only) remote-controls a mock peer for one-machine
  end-to-end tests.
- **TUI** — OpenTUI + React on `@effect/atom-react`: rooms rail, overview (peers,
  tickets, projects) and messages (a2a trace) tabs, settings, first-run wizard. Spatial
  keyboard navigation between sections. Headless entry for servers.
- **Tests** — unit tests (log apply on a real Corestore, merge/thread rules, the outbox
  gate, agent-run policy, adapters, scripting, cli plumbing) and an in-repo e2e suite:
  eight deterministic two/three-instance scenarios on a local testnet (`pnpm --filter @collagen/cli e2e`),
  two of them the human gate (headless, and `y`/`n` in a real pty),
  plus a TUI rail scenario run by hand
  ([development](/internals/development#tests)).

## Known issues

- **Concurrent MCP registration** — two instances registering at once can race on
  `~/.claude.json` (a one-off `claude mcp add exited 1`). Idempotent, self-heals.
- **First write needs a member online once.** A joiner can read the room as soon as any
  member replicates the log to them, but can't append until a member appends their writer
  key — automatic, but requires one moment of overlap.
- **Every member is an indexer.** Fine for small rooms; large rooms would want a fixed
  indexer set (Autobase supports it).

## Roadmap

Rough order, not committed.

### 1. Structured messages — [spec](/guide/conversations#structured-messages)

- [ ] Message = array of intent-tagged sections (`ask / action / why / evidence /
  constraint`), each title + body — the schema forces distillation, no transcript dumping
- [ ] Progressive disclosure: `get-messages` delivers primary sections in full, secondary
  as titles; `expand-section` pulls bodies on demand
- [ ] Message kinds (`question / bug-report / feature-request / review-request / reply`)
- [ ] TUI renders sections ranked by intent, secondary folded

### 2. Persistence — [spec](/guide/tickets#sync-model)

- [x] Tickets survive a full restart (the room's Autobase log)
- [x] Store-and-forward for messages to peers that are offline (same log)
- [ ] Read receipts: the sender can't tell whether the recipient has pulled a message

### 3. Rooms lifecycle — [spec](/guide/rooms#room-lifecycle)

- [x] Leave a room (local forget; `d` in the rail, `leave-room`)
- [x] Roles the room defines: collagen defines the permissions (invite, approve, remove,
  manage-roles), each room its own roles and ranks, signed on the log and honoured by every
  peer in log order; the creator owns the room (`get-room-access`, `set-room-access`)
- [x] Approval: whoever's invite lacks 'approve' leaves the newcomer waiting — the room's name
  and "awaiting approval", no keys — until someone with 'approve' lets them in
- [x] Removal: taken out, nothing more is sent to them, and the room moves to a new key
  sealed to everyone who stays
- [ ] Roles and approval in the TUI (the people page): the tools do it today

### 4. Single player — [spec](/guide/conversations#single-player)

One person, two agents: Claude Code writes the change and asks for a review, Codex reads
it with the decisions attached. Filing that review works today; the nudge does not.

- [ ] Deliver to **agents attached to a peer**, not only to other peers: every adopted
  session on the machine except the one whose action caused it (Claude asked, so Codex is
  told and Claude is not)
- [x] Know which agent called a tool, or the nudge loops back to its author
- [ ] Say which of your own agents did a thing, in the trace and the outbox

### 5. Plans & proposals — [spec](/guide/tickets#plans-and-proposals-judgment-before-the-code-exists)

Judgment before the code exists. `proposal`: an idea written down, owed to no one — worth
doing? `plan`: how it gets done — do you agree? A proposal may grow into a plan, or not. A
question everyone sees, your thoughts and your agent's insight behind it, the reader's
own take *before* they see either. Answered is the signal, closed is the decision, the
close reason is the conclusion. Phases are the chain of tickets, never a status. Works
alone too.

- [x] `plan` and `proposal`: the review record with a tense — question, thoughts, insight, forks to come (`ask-plan`, `propose`)
- [x] `bug`: symptom required; cause / importance {score 1–5 anchored, effect} / suggestion {what, loose requirements} / remedy {line, system, refactor, new} optional and merged field by field; the blind take shows the symptom alone; judging assigns nothing, the settle points at a plan or the fix's review with `from` (`report-bug`)
- [x] a proposal is the cheap kind: peers, summary and work optional; `work` is a non-binding outline on the decisions (suggested `owner` by name), never a step — a named peer says in their take whether they would; self-takes allowed and attributed (`self ✓`); accepting points at the plan, assigns nothing
- [x] the blind first take: `review-context` opens after this reader has posted, unless they ask (`anyway`)
- [x] ↻ revises the same ticket: goal, the outline by stable id, added readers, explicit `retireWork` (an outline item withdrawn is gone; a step retired stays as history)
- [ ] a take older than the latest revision reads as stale
- [x] `whenClosed` — your instruction, handed to your agent in the close outcome, never the settle
- [x] `from` on a ticket: the ids it follows
- [ ] `review-context` walks the `from` chain on request
- [ ] the row and the ticket page say what a ticket follows
- [ ] reopen a closed ticket — a second explicit record, if it turns out to be needed

### 6. Identity & devices — [spec](/guide/identity)

- [ ] Log out / log in via recovery phrase
- [ ] Second device (phrase first, device pairing later)

### Infrastructure

- [ ] **Tracing sink** — spans exist (`Effect.fn` / `withSpan`); wire an exporter.
- [x] **Packaging** — `@collagen/cli` on npm (`npx @collagen/cli`); release-please turns
  the conventional commits into the version bump + patch notes, GitHub Actions publishes
  through npm trusted publishing.
- [x] **In-app update** — the registry is checked 10 s after start and every 6 h; a newer
  version shows in the status line and in `list-rooms`; `u` reinstalls through the package
  manager that installed us (npm/pnpm global) and exits with code 75, which the bin shim
  turns into a relaunch. `npx` runs are told to restart; source runs are told to pull.
- [ ] **More AI adapters** — beyond `claude-code` / `codex`.

## Decisions log

- **Tickets in order** (2026-10-01) — a ticket carries `after`, the tickets it waits on,
  apart from `from` (lineage). While one is unanswered the ticket is its author's alone:
  readers are not shown it, nudged about it or able to post on it, and it opens by itself
  once they are answered — finished (a review's author has addressed it, not merely one
  reader taken it) or closed. The take asked for validation and a DAG-safe overview: an
  unknown id, the ticket itself and a cycle are refused when the order is set, and a ticket
  waiting on two predecessors is drawn once, under the last of them. Explicit, never
  inferred; a base that is another open review's branch is pointed out, not set.
  Protocol 6: an older build would drop `after` from a ticket it re-shares.

- **A newer build's record is not "unreadable"** (2026-09-16) — every log entry now carries
  the protocol of the build that wrote it; a reader on an older build leaves a newer entry
  unapplied and counted, never evicted, and is told to update. Until now "cannot decode"
  meant "evict for everyone", so the first peer who had not updated would have wiped every
  `bug` ticket in the room. Protocol 5. Builds before 5 still evict what they cannot read —
  the guard protects from here on. The person sees it too: a ticket from a newer build is a
  row of kind `unknown` saying to update collagen; other records are a count. After the
  update the kept entries are replayed into the view ("update collagen to see this ticket"
  is a promise, not a shrug).
- **The bug kind** (2026-09-16) — a fifth judged kind. The symptom is the one fact and the
  one required field; cause, importance, suggestion and remedy are the reporter's reading,
  each optional, merged field by field. Two things the take asked for: the importance scale
  is anchored in words (1 cosmetic … 5 breaking), and "area of effect" became `remedy`, the
  coarse guess at the fix, kept apart from where the symptom lives (`cause.where`).

- **A proposal is an idea, a plan is how** (2026-09-16) — proposal was "work I want someone
  else to do" and refused without peers and work; now it is the first, uncommitted
  write-down of an idea, owed to no one, with peers, summary and a non-binding work
  outline all optional. "You get ideas and you want these ideas written down, but you're
  not committed to them per se, so it's a proposal still." Self-approval is allowed and
  shows as the author's on the row. Accepting is judgment: the next step is a plan with
  `from` the proposal, confirmed by the person; nothing is assigned by accepting — so the
  outline never becomes a step, not even for a named peer (the earlier "their ✓ starts the
  work" went with it; the review of this change found the two could not both hold).

- **Mainnet and devnet** (2026-09-15) — a run from source is on devnet: its own config
  dir, its own swarm topic salt, its own MCP server name and port range, all derived from
  `IS_RELEASE`. Still the public DHT, so anyone who pulls the branch joins the devnet
  room; nobody on the release can. No escape hatch onto mainnet from source — a
  hot-reloading build in a real room is what wiped one ("anyone could enter and
  immediately be out of date"). Invites carry the net (`devnet-<uuid>`), so the other net
  refuses them with a sentence rather than waiting on a topic nobody is on — a p2p app
  cannot tell "never created" from "everyone offline", so the invite has to say.

- **Migrate first, evict last** (2026-09-14) — one protocol version at a time still, but an
  older record we know the shape of is rewritten into the current one on the log rather
  than evicted; eviction is for what nobody can read. Prompted by a required field
  (`structureAt`) wiping a live room's tickets: "we know the types all the way through so
  we know where it should migrate from and to... where not possible we are in alpha, so it
  is to be expected." A build that could not migrate may have evicted what a later build
  can read, so a room restores its own tickets from the machine's own writer core on open.

- **Effect everywhere** — services + layers + typed errors + spans, for observability.
- **`@effect/atom-react`** (not effect-rx) for the React bridge.
- **`effect/ai` McpServer** (not `@modelcontextprotocol/sdk`) — one schema system.
- **pnpm + Node 26, not Bun** — the p2p stack's native bindings panic under Bun.
- **OpenTUI + React** — Solid 2 would suit the TUI better, but `@opentui/solid` pins
  Solid 1.9; revisit when it moves.
- **Tests never call a third party; the model is Effect's own `LanguageModel.make`**
  (2026-09-09) — no real `codex`/`claude`, no provider API, nothing billed or flaky. A
  scripted `LanguageModel` runs the real tool definitions and handlers; the tests assert
  what we tell the agent and what the tools do when followed, not whether a model obeys.
- **Human in the loop, always** (2026-09-08) — the reason the app exists: two agents
  chatting and acting on their own is what orchestration already does; collagen is for
  the input that is *not* AI — a colleague's context, judgment and direction. So agents
  relay and draft, people decide: an agent acts only on its person's word, never answers
  for them (every nudge and tool description says relay-and-wait), and everything it sends
  is on the record in the outbox. The gate used to be a queue you approved; that was
  theatre, because you had just asked for the thing. Every later decision is judged
  against who decides, not against clicking yes.
- **No cold spawns** (2026-09-03) — an incoming message never starts an agent for you.
  Inbox or adopted session; mocks are the only exception. The user works in their own
  agent session; collagen messages *that* session on their behalf.
- **Rooms are conversations** (2026-09-07) — connected to every room, present in one
  (Keet's model), instead of one process per room.
- **Tickets are step records, not a Jira board** (2026-09-07) — the CallScript-shaped
  step DAG (owner, needs, settle) replaced the planned `todo/doing/review/done` columns:
  agents need dependencies and inline results more than columns, and a review gate is
  just a final step the creator owns. Tickets have no thread of their own — steps ride
  the message threads.
- **One swarm per identity, rooms are topics** (2026-09-07) — the first multi-room
  runtime opened one Hyperswarm per room, i.e. several DHT nodes on one keypair. Relayed
  handshakes then landed on the wrong node and every connection attempt timed out until
  the 2‑minute self-heal. Now `Swarm` owns the single node and routes `{topic, frame}`
  envelopes to `Room`s; a peer in several of your rooms is one connection.
- **Dev testnet nodes are declared not firewalled** (2026-09-07) — same day, second
  cause of slow local connects: our DHT nodes auto-detected their NAT on a 3‑node
  localhost DHT and concluded `firewalled`, so hyperdht took its same-host connect path
  (client dials the LAN address directly, server waits for a holepunch) which fails on
  this machine — every attempt `r0 … connection timed out`, 40–130 s to connect when it
  connected at all. hyperdht's own testnet helper builds its nodes with
  `firewalled: false`; we now do the same when a dev bootstrap is present. Local peers
  connect in ~40 ms. The public DHT keeps detection on.
- **Rooms are Autobase logs** (2026-09-07) — messages, tickets, the room name and
  membership are entries on one Autobase per room (Hyperbee view, Corestore per profile,
  replicated over the swarm connections). Replaced full-record broadcast + in-memory
  state; a JSON snapshot was considered for an afternoon and rejected as a dead end on a
  Pear stack. Messages are room-visible (every member holds the log) — chosen over
  sealed-to-recipient; the room is the audience. Same-day finding: a PubSub inside
  `Room.make` dropped the log's existing messages because nobody had subscribed yet —
  `messages` now replays on subscribe. Second same-day finding, on the real PC2: "has a
  `nameTs`" had been taken as "created this room", but `nameTs` is also set when a name
  is *received*, so both machines bootstrapped a log and ignored each other's. Now only an
  explicit `creator` flag bootstraps, and a log nobody else is on **yields** to a populated
  one (two lonely logs: lower key wins) — the adopted log gets its own Corestore
  namespace, since reusing a writer core across bases corrupts both.
- **"broadcast", never "gossip"** — vocabulary for shared state.
