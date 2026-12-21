# End-to-end scenarios

Two or three real instances of the cli on a local hyperdht testnet, driven over
their MCP servers with `curl`, judged by their log files. These caught every
real bug the unit tests couldn't (connection stalls, a PubSub that dropped
history, two peers each bootstrapping a log, …). Run them after anything that
touches `packages/p2p` or the services.

```sh
pnpm --filter @collagen/cli e2e          # the deterministic set, side by side, ~1 minute
E2E_ONLY="log attach" pnpm --filter @collagen/cli e2e   # a few of them
E2E_JOBS=3 pnpm --filter @collagen/cli e2e              # fewer at once (default 6)
bash apps/cli/e2e/log.sh                 # one scenario, ~5 s
COLLAGEN_E2E_OUT=/tmp/x bash …           # where output goes (default $TMPDIR/collagen-e2e)
```

Prerequisites: `pnpm install`, `python3`. Nothing of yours is touched: every
scenario is an island with its own `HOME` under `$COLLAGEN_E2E_OUT/<scenario>/home`
(so its own `~/.config/collagen-devnet` — a run from source is on devnet — `~/.codex`, `~/.claude`), its own generated profiles
(`alice-<scenario>`, `bob-<scenario>`; `carol` is created on the fly), and its own
testnet. Profile names decide MCP ports, so scenarios never collide and run in
parallel. Instances start with `COLLAGEN_REGISTER=0`: no agent CLI is ever run to
register the MCP server.

There are no fixed sleeps. `mcp` waits for an instance to answer, `wait_for_peer` for
presence, `admitted <who>` for the log admission, `wait_until` for any condition — a
scenario is as slow as the thing it waits for, not as slow as a guess. A negative
assertion ("nothing reached bob") is the one place a short sleep stays.

| Scenario | Proves |
| --- | --- |
| `connect.sh` | two peers started together greet within seconds; alice makes an invite, bob joins with it, is let in and admitted to the room's encrypted log (every scenario's joiners come in this way: `start` has alice make each one an invite) |
| `ticket-thread.sh` | a ticket step is delivered on the same thread a plain message between those peers uses; with `set-steering act` the step and `get-messages` both say so |
| `log.sh` | admission; a mock settling its step; a message to an **offline** member delivered on return; a solo restart keeping the ticket, re-delivering the pending step, keeping the unread ack |
| `three-members.sh` | three indexers: the view advances with 1 and 2 offline; the absent one catches up |
| `leave.sh` | leaving a room forgets it locally and moves focus; the last room can't be left |
| `outbox.sh` | no gate, and a receipt: an agent's `send-to-peer` / `create-ticket` reaches the peer at once (the tool answers with the outcome, not a promise), each is recorded in `LocalState.sent`, and the records survive a restart |
| `outbox-tui.sh` | the outbox in a pty: two messages and a ticket go out on the person's word; the overview lists the ticket at once with nothing about approval on screen; `5` opens the outbox — kind · project/ · who for · what about — `enter` unfolds the text one carried in full, `end`/`home` scroll a 40-line body to its last line and back (header counts the rows, each drawn once, the brand above unmoved), `←` comes back out of the record to the list with the cursor where it was, and `←` on the tab bar walks back through the tabs instead of leaving for the rail. Screen-level checks need pyte (`pip install pyte`, or `PYTE_PATH`); without it they are skipped |
| `waiting-tui.sh` | who wants in, and the log, in a pty: carol comes to alice's room with no invite; beside the room's name alice reads `1 waiting (w)`; `w` opens who it is — carol, at the door with no invite — and `enter` lets her in (she writes); `l` opens the log, every line whole, `home` reaches its first line, `esc` goes back; her agent reads the same log (`get-activity-log`, the last lines or only warnings and errors) and `open-activity-log` / `open-waiting` put those pages on her screen, while bob, with no screen, is told so. Screen-level checks need pyte |
| `merges-tui.sh` | the merges tab in a pty: alice's project (origin `acme/sandbox`, `origin/HEAD` → main) and the stand-in host saying #6 and #5 were merged into main; her review links #6. `3` opens the tab: the latest first, by title with number · branch · age, her review on a line under #6 and nothing under #5; `p` hands #6's pull request to the browser opener; `enter` on the ticket's line opens its page and `esc` comes back with the cursor on that line; `o` there hands the ticket's review page to the opener, and `o` on a merge the project's merges page (`/merges/<roomId>/<project>#<number>`); the room's address is served too, and goes on to a project's; the page's data, read as the page reads it, has #6 linked to its pull request with her ticket under it and nothing under #5, a project not here has none; `open-merges` opens the page of a project named, or her first, and refuses one not hers. Screen-level checks need pyte |
| `code-decisions.sh` | why code is the way it is, from its history: alice's project is a real clone whose main holds #5 (a merge commit) and #6 (a squash), and the stand-in host names those commits (`merges.json`); her review links #6. `code-decisions` from a line #6 changed gives #6, her ticket and only the decision about that file, the other counted; from a line inside #5's merged branch, #5 and no recorded why; from a line a branch merged by hand brought, no merge (not #5, which holds it too); from the file and from #6 by number, the same; a line not committed, no merge; a line the file has not, refused |
| `ticket-tui.sh` | the ticket page in a pty: ↓ to the tickets list, enter opens the ticket (cursor on its steps), ↓ walks to diagnostics, enter runs the transcripts diagnostic (the log shows the ask), esc returns to the list; the ticket's header names its kind in the app's words; `?` on the overview opens what the kinds, marks and states mean, holds the keyboard (↓ scrolls it, reaches no section), and `?` gives the lists back |
| `weigh-in.sh` | ticket updates reach everyone the ticket concerns: the creator hears bob settled (a `ticket-update` on her thread with him); carol, not asked, weighs in with a tagged message to alice — bob, owner but not recipient, hears she did |
| `transcripts.sh` | transcripts on request: bob adopted the pair thread into a fake codex session (rollout file in a temp `CODEX_HOME`); alice's `request-transcripts` reaches him and **waits** — nothing on her disk, the ask readable in his `list-transcripts` — until his `share-transcripts`, then the slice from adoption on comes back directly and is filed; older lines are not included; a second share finds nothing waiting |
| `review.sh` | review tickets, 0 to many reviewers: `ask-review` brings the decisions (branch and link read from the project's `.git`, decisions with how the user steered each one, forks with file:line); a hollow review is refused; the headline only in `get-ticket`, the decisions via `review-context` (whole, or `about` one file); with **nobody asked** the ticket has only the author's step and nothing is pushed to anyone; bob **posts** a review onto a step of his own, carol posts hers beside it, bob's second post revises his own, an **unasked** reader is welcome and takes nobody's step, settling someone else's step is refused, and the author's own step finishes the ticket; **amending** the decisions tells both readers the code moved; the decisions reads back with the author stopped; a reader's **first** `review-context` opens the review's page (handed to a stand-in opener — a test never opens a browser), not again and not on the author's own reads, `open-review` opens it on request, and with `openReviewPage` switched off (`set-settings`) nothing opens |
| `review-page.sh` | the review page: a real git repo, a branch off main; `/review/<id>/data` reads `main...branch` from alice's clone and puts each hunk under the decision whose `where` claims it, the fork beside it, the unclaimed hunk under "not explained", a test file in no unit but listed apart by its describe and test titles; the Solid page and its built script are served, nothing outside the build is; another Host is refused (403), an unknown ticket is a 404, and the server listens on loopback only; with the pinned TypeScript present (the repo's own stands in), a hover gives a call's signature and a peek opens its declaration with its doc comment, paths outside the tree and non-code files are refused, the install endpoint refuses a request without the page's header or from another origin, and the clone is left untouched; with `/events` held open, revising the decisions and committing to the branch each say `changed`, and the data then has the new commit; a tab marked `?take` is served the same page; PHP through a pinned Intelephense (fetched once into the test output's `tools/`), started as the page would on opening: a hover answers partial until the project is read, then whole on the branch's own interface, on a Composer package's method from the clone's untracked `vendor/`, and on a PHP function, and peeks that say branch, package and built into PHP. `KEEP=1` leaves alice up and prints the url |
| `review-running.sh` | a review that shows its change running: `ask-review` refuses a credential in a page's url (a password, a token in its query); the review is filed with its pages and its agent reads them back; the page's data lists them, a loopback one marked local |
| `review-chat.sh` | asking your own AI on the review page: with the mock set, a question about selected lines at the commit the page shows streams its answer into the live chat, the selection beside the question; a commit the clone lacks, an empty question, a path outside the tree and a write from another site are refused; a follow-up goes on with the conversation; a restart keeps which conversation it is, and the next question goes on in it; New chat empties it and forgets it. `KEEP=1` leaves alice up |
| `review-request.sh` | a review asked for without a ticket: alice's clone has her branch and a Claude Code session log on it (cwd and gitBranch on every entry), beside a session elsewhere; a stand-in `claude` on `PATH` (`fake-claude.mjs`) plays the filing job. bob's `request-review` reaches her; with her steering for review asks not chosen, nothing runs — not even on her yes — and bob hears it waits on her; at just do it her yes runs Sonnet with `--add-dir` on the copy collagen made of that session (and not the other), the change beside it, and only the filing tools; it files the review ticket in her name, on her branch, naming the conversation, with her words as the decisions, the session log untouched; bob hears filing then filed, and his review step arrives. A review bob already wrote goes on the next ticket as his verdict, on a step of his own. Asked while she is offline (bob names the project, which he cannot see), it is filed once she is back. At ask first her agent is told to ask her, bob hears she is asked, and her decline reaches him with her reason. `KEEP=1` leaves both up |
| `review-question.sh` | a question about a review its decisions do not answer: bob asks alice's AI (`ask-author`); with her answering steering not chosen it waits and bob hears why, his AI's guess (`guess-reason`) goes on her why as an assumption; on her yes a stand-in `claude` (`fake-claude.mjs`) reads the conversation she did the work in and answers with `review-question`; bob gets the answer, and her answer settles bob's guess on her why (corrected, the real reason in its place); a question that finds a flaw, with her work steering at just do it, is handed to the conversation that built the work, and bob hears it is being fixed |
| `self-review.sh` | a self-review, single player: alice's Codex conversation (its calls carry their thread) files a review of its change; with her self-review steering not chosen nothing runs, not even on her yes; at never her AI's ask is refused; at ask first the answer tells her AI to ask her, and her yes runs a stand-in `claude` (`fake-claude.mjs`) on Sonnet with only the self-review tools and the diff and Visual collagen wrote for it; it posts its verdict on a `self-review` step marked as its own (changes asked) and a comment on the code; the Codex conversation that did the work is woken (a stand-in `codex` writes down `codex queue`) and its `next-step` holds the verdict and the comment; the jobs list shows it done, with what it cost; at just do it it runs on her AI's ask, `stop-job` stops it while it runs, and nothing more is posted |
| `epic.sh` | epics, shaped by anyone: three related proposals filed together, and the third filing offers an epic; alice makes one with them in it; bob — not its author — adds a proposal from another project, takes one out, and moves his to an epic of his own; an epic is never part of another; a plan grown out of a part is offered the epic, never put in it by lineage; progress counts done against counted, and excluding dropped work takes it out of the count; anyone orders it, for reading only; closing waits until everything in it is resolved, then closes on that alone; reopening needs a reason; a closed epic takes nothing in, and close-ticket points at the epic tool. Turns made at once are p2p's unit tests. `KEEP=1` leaves alice and bob up |
| `review-tui.sh` | the decisions on screen: in alice's TUI ↑ from the steps reaches the ticket's `decisions` section (branch → base, counts, her summary), `enter` opens the decisions in full — each decision with `the user:` / `the agent:` and where it landed, each fork with the option not taken — `←` back to the ticket; `o` on the review ticket's row hands the review page's url to the browser opener (a stand-in on `PATH`) |
| `order.sh` | tickets in order: alice files a review `after` another; bob is not shown it — not in `get-tickets`, `review-context` or `post-review`, no step in his inbox — while alice sees it waiting; an unknown id, the ticket itself and a cycle are refused; a base that is another open review's branch is pointed out and not set; bob's review alone does not open it, alice addressing the first does, and bob's step arrives |
| `board.sh` | the board in the browser: `/board/<short room id>` serves the page on loopback (another Host 403, a full room id 404, a room alice is not in has no board); a ticket whose step was handed to bob is in progress, one waiting on it is to do and on alice's board alone, one she dropped is done and says so; every step answered moves it to done, and the board's live token moves with it. `KEEP=1` leaves alice and bob up and prints the url |
| `task-log.sh` | a task as the log of its work: alice takes her own task step, which starts it; she changes code, draws and reads a frame, and logs decisions in her words only. Collagen attaches the lines changed since the last decision and the frame read (`A1/Cart`); a fork that departs from the drawing says so; one with no reason is refused. Bob reads the log. Settling with code no decision covers says a decision is due. Her ask-review with no decisions takes them from the log (a fork stays a fork) and comes from the task; a decision logged later reaches the review; bob's review with no task gets one filed |
| `attach.sh` | attachments: alice `attach-files` a screenshot and a collected transcript to a ticket — references on the log, no file moves; bob's `fetch-attachments` lists them (name, type, size, holder, note) and fetches: bytes arrive directly, byte-identical, filed under `attachments/ticket-<id>/` with the record beside, the transcript with the transcripts (meta: origin, via); a missing path is refused; an unknown id is refused |

## Manual scenarios

Not in `run-all.sh` — they need something the machine may not have.

| Scenario | Needs | Proves |
| --- | --- | --- |
| `tui-sidebar.sh` | `pip install pyte` (set `PYTE_PATH` if not on `sys.path`) | the TUI in a pty: rooms rail, unread dot, online bubble, switching rooms, the `+` frame — rendered with a real terminal emulator (`render.py`) and judged from the key trace |
| `update.sh` | network, ~10 min (two global installs) | the in-app updater: the current build installed globally into a temp prefix, a fake registry (`fake-registry.py`) serving the same build as `9.9.9-alpha` and proxying everything else to npm; the TUI notices, `u` installs from it, the app exits 75 and the bin shim relaunches the new version in the same pty |

## Writing a scenario

- Build JSON arguments in a variable first, then pass the variable. macOS ships bash 3.2,
  which mangles `\"` escapes nested inside `"$( … )"` — the call reaches the server as
  invalid JSON (`-32700 Parse error`) while a loose assertion may still pass.
- Assert on the exact answer (`^"adopted: …`), not on a word that an error text might also
  contain. Assert tool calls in agent output by their `"tool":"…name"` form, never by the
  bare tool name — the message text under test may mention it.
- Profiles are generated fresh by `prep_profiles`, so a scenario never inherits another's
  state. Nothing waits for approval any more: what an agent sends goes out at once (see
  `outbox.sh`).
- Wait for the condition, never for a duration: `SA=$(mcp $A)` blocks until alice is up,
  `wait_for_peer` / `admitted bob` until bob is present and writing, `wait_until` for the
  rest. Files live under `$CFG` (the scenario's `~/.config/collagen-devnet`), never `$HOME`.
- Paths and the TUI: `HOME="$SHOME" … script -F -q "$PTY" bash -c "stty …; $TUI"` — `$TUI`
  is alice's TUI command for this scenario. Wait for the app to have PAINTED before the
  first key (`wait_pty "$PTY" tickets`): the opening animation mounts the app only once it
  has settled, and keys pressed before that are dropped.
- Assert about one ticket with `rows <url> <sid> <ticketId>` (its `get-ticket`); `everything <url> <sid>` reads every ticket in full when a check needs to look across them
  answer: step ids repeat across tickets (every reader's review step is
  `review-<their name>`), so a blob-wide pattern can pass on another ticket's step.
- Drive a peer with `drive_until <label> <pattern> <url> <sid> <json> <check cmd…>`, not a
  bare `drive-peer`. A drive is fire-and-forget over an ephemeral frame, and the first
  frame to a freshly connected peer can be dropped — the same drive sent twice always
  lands. `drive_until` re-sends until the effect shows, so only use it for idempotent
  actions (`settle-step` yes, `send-message` no). The peer must already hold the ticket:
  `wait_until … goals $B "$SB"` first.
- Start the room's creator first. A peer joining with `--room` alongside the creator can
  create a log of its own before hearing about theirs, and the room splits.

## Reading a failure

Start with the instance logs in `$COLLAGEN_E2E_OUT`. Connection lines say
`swarm connection: <key> out|in <host:port>` and `… closed · r<bytes>/w<bytes> · <reason>`;
`r0 … connection timed out` means the handshake worked and the data path did not.
`room log created|opened … writable=…`, `admitting …`, `admitted to the room log`
tell the admission story. Presence problems show as no `peer online` line.

Each peer's stderr is in `$COLLAGEN_E2E_OUT/<scenario>/<who>.err` — a crash that would
otherwise look like "the MCP server never answered" is there. `run-all.sh` prints the
FAIL lines and any stderr of a red scenario at the end.

Harness hygiene: the harness kills instances by pattern (`--profile <who>-<scenario>`),
never by the wrapper pid — an orphan keeps the deterministic MCP port and the next
instance silently moves to an ephemeral one while your curls hit the ghost. A scenario
stops its own peers and testnet when it ends, however it ends (`lib.sh` traps exit);
`KEEP=1` leaves them up to look at.
