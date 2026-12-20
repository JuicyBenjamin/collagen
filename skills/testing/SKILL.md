---
name: testing
description: Use before writing, changing or keeping any test in collagen — a vitest file, an e2e scenario, a test pinned to a bug — and whenever a change touches a test file. Says what earns a test, what never does, the shape a test has, and when a test is written only to be deleted.
---

# Tests earn their place

A test is there to help us, not to look thorough. Running them is cheap (the
three suites take seconds). Writing them, reading them and keeping them true
through every change is not. So every test that runs must be able to fail for
a reason we would care about. Few is good. None is a fine answer.

## The gate

A test is kept only when all three are yes.

1. **Quiet or costly?** If this broke, nobody would see it at a glance, or it
   would cost: data lost or changed, shown to the wrong person, sent twice or
   never, done in a person's name without their word.
2. **Can it fail?** Name the one change to the code that turns it red. If the
   only such change is editing the same words, constant or table the test
   repeats, it is a copy, not a test.
3. **Not guarded already?** Not by the type checker, lint, another test, or
   an e2e scenario.

## What earns a test

- **What peers write and merge**: records, ids, clocks, close and reopen.
  Skill: `replicated-merges`.
- **What is stored**: the state file, the room log, old shapes read by a new
  build.
- **Who sees what**: a ticket, title or count reaching someone it should not.
- **Security**: signatures, roles, paths outside the tree, credentials in a
  url, HTML or CSS another person wrote.
- **Acting in a person's name**: the steering gate, auto-merge, posting to
  the host, waking an agent that costs money.
- **Text from outside**: a host's JSON, a harness's stream or log, a
  lockfile, git's own files.
- **An algorithm whose wrong answer looks right**: a diff, a line followed
  across commits, a stack walked, columns fitted.
- **A bug that came back**: one test, the bug named in a comment above it.

## What never does

- **Wording.** A sentence, label, glyph, hint, prompt or tool description.
  When the logic behind a sentence matters, assert the branch (a tag, a
  kind, who, a count), never the sentence.
- **Layout and rendering.** Rows, coordinates, animation frames, a screen in
  a pty.
- **A constant or a table.** Not against itself, not against the docs.
- **A one-liner.** A ternary, a `startsWith`, a template string, a lookup.
- **`f(x)` equals `f(x)`.** Nor set then get.
- **A fixture read back.** What the test built, or a call it scripted.
- **An expected value made the way the code makes it**: the same template,
  or the function under test.
- **A stand-in.** The mock adapter, a scripted model, handlers copied into
  the test.
- **Our own modules mocked.** Mock only where collagen ends: a spawned CLI,
  the model, time, the network.
- **A library.** zlib, the highlighter, Autobase.
- **Something gone.** A string from a removed feature not being there.
- **What the type checker guards.**
- **A rule again through each caller.** The rule is tested once, where it
  lives.

## The shape

- **A flow, start to finish, through the seam a caller uses.** One test
  files a ticket, takes it, revises, addresses and closes, and says what is
  true at each stage. Not a test per stage, each with its own setup.
- **Rows of one question are one table.** Input and expected, in a list,
  one test.
- **A merge is every order.** Every permutation and grouping of three
  conflicting copies, the whole record compared.
- **Expected values are literals**: a worked example, the ticket. A name
  says what is true ("a closed ticket counts toward its epic"), not how.
- **One level.** e2e for what needs two real peers, a restart, real git or
  a real process. A unit test beside it only for what e2e cannot reach:
  turns made at once, clocks that disagree. Never both for the same thing.
- **An e2e check that can be skipped is not a check.** Behind `if pyte is
  installed` it rots unseen.

## A test to see it work, then gone

Write a test when it is the fastest way to see new code work, or to hold a
bug still while you fix it. Before the commit, put it through the gate. It
stays only if it passes; otherwise delete it. Say so when you hand over:
"two tests written to build this, deleted".

## Each change

- At most one test file added or changed. More means the tests follow the
  code's shape, not its behaviour.
- For each test kept, the hand-over says what break it catches.
- A test in your way that fails the gate: delete it in that change. One
  that only pins wording: change it to assert the branch.
- A test that fails is never left failing, skipped or loosened to pass.
  Find out whether the code or the test is wrong first.

## Bugs this would have caught

From the audit of December 2026: 109 files, 739 tests, 33 e2e scenarios.

- `portForProfile("alice", "mainnet")` was expected to equal
  `portForProfile("alice", "mainnet")` (`mcpAddress.test.ts`). The same in
  `topic.test.ts`, and copied into `ticket.test.ts`.
- "Every entry we write says which build wrote it" asserted only that one
  ticket was read back (`RoomLog.test.ts`). It passes with the stamp gone.
- `RelayAgent.test.ts` scripted a model's tool calls, ran them through
  handlers copied into the test, and asserted the script came back. The
  real handlers never ran.
- `Outbox.test.ts` expected `"wrote message"`, the string its own mock of
  `Dispatch` returns.
- `languageTools.test.ts` checked `TOOLS[id].id` is `id`, that a config
  field is the constant assigned to it, and a path built with the same
  template as the code.
- `askMachine.test.ts` and `questionMachine.test.ts` are one file twice,
  each reading its own moves table back.
- `kinds.test.ts` fails when the guide's wording drifts from a constant:
  a lint, filed as a test.
- A ticket waiting on another is its author's alone: proved in `order`,
  then again through `board`, `ticketTabs`, `ticketView`, `mergeTickets`
  and `order.sh`.
- `wrap.test.ts` expects `wrap("abcdefghijkl x", 5)` to give
  `["abcde", "x"]`: seven letters lost, and the test holds it in place.
- `nextStep.test.ts`, `roomHealth.test.ts` and a whole prompt in
  `ticketUpdates.test.ts` assert sentences. Real logic, red on every
  rewording.
- `outbox.sh` greps a log for "awaiting your approval", a feature removed.
  `review-running.sh` checks that an id it just matched as a uuid is a uuid.
- `ticket-tui.sh` and `review-tui.sh` assert tab glyphs and the legend's
  words, behind a pyte check that skips them without failing.
- One change touched two test files and added tests shaped like their
  fixtures.

## Checklist

- [ ] Does the change need a test at all? Would we notice quickly and fix it cheaply?
- [ ] For each test: which one change to the code turns it red?
- [ ] Any assertion on a sentence, label, glyph or position? Assert the branch.
- [ ] Any expected value built by the code under test, or by the test's own mock?
- [ ] Anything of ours mocked? Any handler or table copied into the test?
- [ ] Is this already proved by another test, an e2e scenario or the types?
- [ ] Several tests with the same setup? One flow, or one table.
- [ ] At most one test file touched? Tests written only to build it deleted?
