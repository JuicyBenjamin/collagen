# Reading a review

A pull request shows the files a to z. Related changes end up far apart, unrelated ones
side by side, and the intent behind them is gone — worse when an agent wrote the code.
A collagen review ticket already carries the key to put it back together: its **decisions**
names, for every decision, `where` it landed (`file:line`), and for every fork,
`at` (`file:line`). So the review can be read **by intent**.

## Opening it

`o` opens a review ticket in the browser — on its row in the overview's ticket list (the
hint says so when a review is selected), on the **decisions** section of its page, or on the
full decisions page:

```
http://127.0.0.1:<instance port>/room/<room>/ticket/<ticket>
```

Every page lives under its room, by short ids: a ticket's page (a review, an
investigation) at `/room/<room>/ticket/<ticket>`, the room's audit at
`/room/<room>/audit`, its merges at `/room/<room>/merges/<project>`.

It also opens by itself when the agent starts reading a review the person was asked for —
once, and only while the [switch](./using-the-cli#switches) for it is on (it is by default;
the agent can switch it off). The agent opens it on request as well (`open-review`).

If that review's page is already open, `o` brings its tab to the front instead of opening
another — on macOS, in Chrome, Safari, Brave, Edge, Arc, Vivaldi or Chromium, which macOS
asks once to allow. Anywhere else (or after a no) it opens a new tab, and the old
one hands it the place — the section and how far down — and closes itself. A
browser that won't let the old tab close leaves two.

The page keeps itself current: collagen tells it when the review's decisions are revised (the
author's agent amends it whenever the code moves), when the ticket moves, or when the
branch's commit in the local clone changes, and it reloads its data in place — what is on screen
stays until the new data is in.

Opening it, the title stands at once; the outline and the code show their shape and fill in
as the diff is read.

It is served by the local running collagen, beside the MCP server, on **loopback only** —
nothing about the code leaves the machine, and a request that names another host is
refused. The url also goes to the activity log (`l`), for a machine with no browser to open.

## What it shows

It is for a person reading code, so the code is the loudest thing on it — after the
purpose. A review's title heads the page — a few words, what the change is for — with its
summary beneath it and where the code is above it, small, so what the change is for is
known before reading any of it (a review filed before titles leads with its summary). Then the change in **units**: code
that together achieves one thing — a component with its sub-components and its
implementation; a service and its routes — each titled by what it achieves ("Big exports
finish"), never by a file. Tests are in no unit: they have [a tab of their own](#tests).
**Every change is shown once**, in exactly one unit; a unit can hold part of a file (one route of a big routes file) and another unit the rest.

- **Who decides.** The author's agent names the units when it asks for the review: a title
  saying what the unit achieves, a line beneath it on what that code does, and the files —
  or `file:line` for one part of a file — it holds. A title that is a file name is refused,
  and the agent is told which changes its units leave out. What they leave out (and all of
  a review filed without units) goes under the decision that points at it most precisely —
  the section titled by that decision — a sub-component in a folder below with the
  component using it. What no decision covers is **Not explained**, read last: a finding in itself, worth a
  question to the author.
- **Order.** Building blocks first: a unit comes before the units that import it, so what
  something is made of reads before what uses it. Otherwise the author's order.
- **Each unit**: what it achieves, the line on what it does, **Decisions:** the decisions
  that shaped it — each a chip that opens it in the column beside the code — then how many
  changes in how many files, and its code: a file's changes under one header. A bar in the
  gutter marks the lines a decision names; click it to open that decision. A change no
  decision covers says so where it sits.
- **Repeated uses.** Files that only apply one change, each the same way — a new component
  put to use on ten pages — are one item: the author's agent names them as a unit that is
  *uses of* another, and it is read right after that unit. One use is shown; the rest that
  match it fold under it (one with a comment on it stays in sight), and **Mark N viewed**
  marks them all. Collagen compares the uses
  itself: a file whose change is not the same as the rest's — it does more, or less — is
  flagged **Differs from the rest** and shown whole, so a wrong grouping cannot hide it.
- **Beside it, the decisions in full**, folded until opened from a chip, a gutter
  bar or the column's toggle: the decisions that shaped this unit — each with its title
  (unless the unit is titled by it), what was done, "Guided by …" naming any skill or agent file (`CLAUDE.md`, `AGENTS.md`) that
  told the agent to do it that way, how the person steered it (their words) and what their
  agent reasoned. A decision that shaped other units too links them. Then the **forks** that fall
  in this unit — what was chosen over what, the reason, and whose call it was.
  It stays in view on scrolling, and a column taller than the window scrolls on its own,
  the code staying put; on a narrower window it opens under the title. When a decision also points at code the diff does not change, a quiet note says the
  decisions may be older than the branch.

A line changed in place is one yellow line: the words that came with a green underline;
the words that went in faded red, struck through. On a line that was mostly reordered (a list put in a new order),
words that only moved are underlined where they are now. Point at the line and the line as it
was appears above it, the word under the pointer lit where it stood. A line where only the
order changed says so beneath it: `order only · 2 moved · nothing added or removed`. Lines pair when at least half their code is shared; less alike, they stay
a red line and a green one.

Forks that fall in no change of the diff close the page. With no diff to read, the page
lists the decisions and where they point.

**Whole file**, on a file's header or on the band above any of its later changes, opens the
file as the branch has it — read from the local clone, never its working tree — every line
numbered, this diff's added lines marked and its removed lines put back where they stood, so
a changed line never reads as new. It opens in place of that file's changes, not
beside them, with the line being read where it was on screen; types and peeks work on
it as on the hunk. "Just the changes" folds it back, again keeping the place. It is offered
when the diff came from the local clone, and not on a deleted file.

A **Markdown** file reads rendered: just the blocks this diff adds and the ones it takes out,
marked green and red as lines of code are, in the order they stand. **Whole file** renders
all of it, its changed blocks marked; **Raw** shows its lines as written.

**Viewed**, on each file's header, marks it as read, as on GitHub: the file folds to its
header everywhere it shows on the page, and the top of the decisions list counts how many
of the review's files are viewed. A mark is for the file as read, at the branch's commit then —
when the author pushes a change to it, it opens again and says "changed since viewed", and
shows **only what moved since that commit**: each of its hunks shows the changes that fall in
it, a count of lines added and removed above them, and a hunk where nothing moved stays
folded, "unchanged since viewed". So three changed lines in an 800-line file are three
lines to read, not eight hundred. "Whole change" switches back to the diff against the base;
ticking Viewed again marks it as it is now. After a rebase the changes since include what the
new base brought in; if the branch was rewritten and that commit is gone, the page says so and
shows the whole change. It works when the diff came from the local clone. Marks are kept by the
local collagen, per review: they outlast the browser, every open page follows them, and the
agent reads and makes the same marks (`review-progress`). They never go to the room.

The plumbing stays out of the way: no decision ids, no pointer lists (each hunk names its
file), and where the diff came from is one line at the foot of the page.

## Visual

The change for a reader who never had the conversation behind it: three
pictures of one place in the product, each with one sentence.

- **Context**: where this is and how it was, with sample content.
- **Problem**: what was wrong or missing there, marked on the same
  picture, and where the task states it: its goal or a decision.
- **Solution**: the same place now, what was added or removed marked.

Under them, the blocks, under a key of their shapes: user flows step by
step, interfaces (a tool, API endpoint or command, with its input, output
and errors), what stays unchanged, data models before and after,
permissions, automations, removals. Each thing in a block has a
description in plain words, with the code's own label beneath it in
quotes; collagen checks each label against the file it names and refuses
what is not there.

Left to right is order in time; top to bottom is a list of separate things.
A row too wide wraps to the next line like text and never turns to fit.

Last, set apart from the picture, the question "Is this the right
approach?": Agree approves the review; Disagree asks which part and what
instead, and asks for changes. It is the same verdict as the review pill's,
and once given it shows there and here.

These are the first blocks. When none fits a part of a change, the agent
says so instead of bending it to fit: the Visual shows "No block fits" for
that part, with the reason, and a link to propose the block it would need
as an issue on collagen's repository.

Read each picture left to right:

| Shape | Key |
| --- | --- |
| Box | Element: on screen |
| Pill | Action: done to it |
| Rounded box | Result: on screen afterwards |
| Box with a heavy left side | Trigger: what starts an automation |
| Box with double sides | Handler: the code an automation runs |

A dashed arrow is a Failure, with its cause on it. Green is Added; struck
through in red is Removed.

Each part links to its decision on the Timeline and to its code.

## How it works

A diff shows what changed in the code, not how the thing it builds behaves. When a change
adds or alters behaviour that moves through states — a lifecycle, a loading sequence, a
handshake — its author's agent can draw it, and the **How it works** tab beside **Code**
plays it.

- **The states are drawn once,** left to right, each saying what a person sees of a thing in
  it. Arrows between them say what takes a thing from one to the next.
- **The things that run it move through them,** beat by beat: page parts, tickets, peers. On
  the left are the sources of what moves them — a service, a person, the local clone. When a
  source gives something, it lights with every thing that needs it, and only those move.
- **A line beneath says what each beat means.** Blue is what is happening now.
- **Before and After** appear only when the change alters a machine that was there. Before
  marks in red what the change takes out; After tags what it adds as new. A machine the
  change brings in has no Before.

The agent passes it to `ask-review` as `howItWorks`. It is refused if it names a state, thing or
source it does not have, or plays a move the machine lacks.

## Timeline

Code, the Visual and How it works show what came out. The **Timeline** shows what went in:
every decision and fork, one point each down a line, in the order the review gives them (a
fork follows the first decision in its file).

- **Each point is its summary:** a decision's title and what was done, a fork's option taken
  over the options not taken. Click it for how it came to be.
- **Disagree with a fork.** Say which option, and the reason. It is a comment on that fork's lines,
  in the review with the rest, said when it is finished, and the author's AI reads it with
  the other comments. It shows beside the code too.
- **Disagreements branch off their fork:** the reader's own, other readers' once said, and AI drafts.

The AI can disagree with a fork too (`review-comments` with `forkOf`), as a draft to
accept, and go to this tab (`open-review` with `view: "timeline"`). A point outside the
diff has no lines to disagree on.

## Tests

Agents write tests by the dozen, and a reader skims them as surely right — so tests nobody
needed pile up and slow every CI run. The **Tests** tab, beside **Code** under the title,
takes them out of the units and asks a different question: not how a test is written, but
whether it should exist at all.

A test file is one named `*.test.*` or `*.spec.*`, or in a `test/`, `tests/` or
`__tests__/` folder. Each file lists the tests this diff adds, changes or removes — each by
its title, under the describes it sits in, marked **new**, **changed** or **removed** —
read from the file at the branch and at the base it forked from. Tests the diff does not
touch are not listed. The decisions and forks pointing into the file sit above its tests.

- **Worth testing** or **Question** records a call on a test, by its file and titles,
  so a push that rewrites its body keeps it; the outline counts how many are judged
  and how many questioned. Calls stay in the browser, per review.
- **Code** opens the whole test as one hunk, what the diff changed in it marked; a line the
  diff shows takes a comment, as anywhere else.
- A change outside every test — a helper, setup — is a click away under the file's tests.
  Beside a changed test, imports and the lines of a describe added whole do not count.

A **Stories** tab does the same for Storybook files (`*.stories.*`; one named as a test,
`*.test.stories.*`, tests with its play steps and stays under **Tests**): each story the diff adds, changes or removes, by its name as Storybook shows it. A
story's picture is not in a review, so the question is its name: does the state it names
make sense, and should it be here? A name that does not is the finding. **Makes sense** or
**Question** records a call; **Code** opens the story.

Tests are found as `describe` / `it` / `test` calls (Vitest, Jest, Mocha, Pest), else as
named test functions (`testFoo`, `TestFoo`, `test_foo`). With no clone to read the files
from, they are read from the diff alone, as far as it goes.
## See it running

A diff does not show whether the change works. When the author's agent knows where it ran,
it says so on the review (`shows` on `ask-review`), and the page lists those pages under the
header — localhost, a preview environment, a Storybook story — each opening in a new tab. A
loopback address runs on the author's machine, so only the author sees it ("on this
machine"); nobody else can open it, so for anyone else it is not listed at all. A url
carrying a password or a token is refused when the review is filed: the ticket reaches every
peer.

## Types and definitions

On TypeScript, JavaScript and PHP files the code answers to the pointer, on added and
unchanged lines:

- a word that can be asked about is underlined under the pointer, and the cursor says it can be
  clicked;
- **rest on it** and its type appears beside it — what a function takes and returns, what
  a value is — with the first paragraph of its doc comment (an overloaded function shows
  its first signature and how many more);
- **click it** to peek where it is declared, opened right under the line: its file and
  line, its doc comment as text (the first paragraph, "More" for the rest), then the
  declaration itself, coloured — long ones fold after eighteen lines, and further overloads
  or definitions fold under one line. It works the same for the branch's own code and for
  a package's types, Effect's or Solid's from `node_modules`, Laravel's or Symfony's
  from `vendor/`; a language's own functions say "built into TypeScript" or "built
  into PHP". `×`, Esc, or a second click closes it.

Each language's server is collagen's own, not the project's, pinned to one version and
not shipped with collagen. The first time a review has code in that language, the page
offers it, and only a click installs it — that exact version, from npm's registry, its
install scripts not run, into collagen's own folder (`~/.config/collagen/tools/`). `×` puts
the offer away in that browser; nothing changes for anyone who never clicks.

| Language | Server | The offer |
| --- | --- | --- |
| TypeScript, JavaScript | TypeScript `7.0.2`, run as `tsc --lsp` — whatever version the project uses, or none | "TypeScript type hints for this review? Installs TypeScript 7.0.2 (about 30 MB), once." |
| PHP | Intelephense `1.18.5`, run on the Node collagen already has — no PHP install needed | "PHP type hints for this review? Installs Intelephense 1.18.5 (about 150 MB), once. Not open source: Intelephense's licence." |

Intelephense is not open source. Hover and go to definition — all the page asks of it — are
in its free tier, so no licence key or purchase is needed; installing it means agreeing to
[its licence](https://intelephense.com/eula), which the offer links. Collagen never ships,
changes or bundles it, keeps its telemetry off (its default), and shows on the page any
message it asks to show. It reads the whole tree — `vendor/` included — before it
knows every type: under a second for a small project, a minute or more the first time for a
large `vendor/`. Until then a hover shows what it knows so far with "Intelephense is reading
the project · 40%", and the page asks again by itself until the answer is whole. What it read
is kept, so the next time — a new commit, a restart, another review of the same clone — it
reads only what changed.

The project gives the code: the branch's commit is unpacked from the local clone into a folder
of its own (`git archive`; the repository and its working tree are never touched), with
the clone's `node_modules` (beside each `package.json`) and `vendor/` (beside each
`composer.json`) linked in so imports resolve to what is installed. A branch that
changes its dependencies is therefore checked against the installed ones. That folder is kept per clone
and moved from commit to commit by what changed, so a file that did not change is not read
again. The server starts as the page opens, stays for the page, and stops after ten idle
minutes.
Removed lines are the base's and are not asked about.

## Where the diff comes from

**The local clone**, which is git, which is the source of truth: the project's folder on
the machine (the one shared or located on the projects tab), `git fetch`, then
`git diff <base>...<branch>`, local refs first, then `origin/`. No host API, no copy of the
code anywhere new. When the ticket names no base, `main` is assumed.

When there is no clone to read — the project is not located here, or the branch is
not in it — and the review's link is on GitHub, the page asks GitHub for the compare
through **the person's own `gh` login**, and says so at the top. Hosts sit behind one interface
(`RepoHost`, `apps/cli/src/services/RepoHost.ts`), GitHub the only one so far; they are also
where the page's back-links come from (the pull request, its checks, the compare), and what
the page acts on the pull request through (below).

**A merged pull request** is still reviewed. Once it is in its base, `<base>...<branch>`
holds no change, and its branch may be deleted; the page then reads the pull request by
its commits — its last commit, fetched from where the host keeps it (`refs/pull/<n>/head`
on GitHub) when the local clone lacks it, against the base just before the merge — and, with no
clone that can, the host's own diff of it.

With none of these, the page lists the decisions and forks with their pointers, and in
place of each one's code says why there is none: the branch gone, the commit not found,
no change against the base.

## The page itself

A small [Solid 2](https://github.com/solidjs/solid) app in `apps/review-web`, with
[TanStack Highlight](https://github.com/TanStack/highlight) for the code: each side of a
hunk (the old lines, the new lines) is tokenized as one block, so a string or comment that
opens on one line colours the next, and the tokens are rendered as the page's own spans —
nothing is ever set as HTML. About 28 KB gzipped. The cli build builds it and ships it in
`dist/review-web`; running collagen from source serves `apps/review-web/dist`
(`pnpm --filter @collagen/review-web build`). The page talks to collagen through
Solid's server functions (`apps/review-web/src/api.ts`), not routes: each is called on the
page like a function and runs in collagen's own process, on its own services, through a
backend the page declares (`src/server/backend.ts`) and collagen provides when it loads the
page's server bundle. Reads are `GET`s Solid can cache; the review's state is a `live`
function the page holds open, so it reloads when the decisions, the ticket or the branch moves.
What they answer is typed once in `apps/review-web/src/data.ts`, which the cli imports.
Every argument is checked in collagen before it is used, calls from another origin are
refused, and only a request naming this machine is answered. The e2e scenarios stand a
fake `gh` in (`COLLAGEN_GH`), so no test ever reaches GitHub.

## On GitHub

When the review's code is on GitHub — its link names the repository or the pull request,
or the local clone's remote does — the page acts on the pull request through **the person's own `gh`
login**. collagen keeps no token; whatever `gh` is signed in as is who the page acts as.

- **Who is signed in**, top right: the avatar and name a review or comment goes out under,
  seen before anything is sent. Not signed in, it says so and how (`gh auth login`).
- **The pull request**: the one the review's link names, else the one whose head is the
  review's branch (the open one, else the latest) — its number, state and decision, linked.
- **Review**: a box like GitHub's "Review changes" — words, and Comment, Approve or
  Request changes (`gh pr review`). GitHub asks for words with anything but an approval,
  and allows only a comment on one's own pull request; the page says both before sending.
- **Comments on lines**, as on GitHub: hover a line and a **+** shows at the code's edge;
  click it to comment on that line, or press it and drag down — or shift-click another
  line's + — for a block of lines in the same hunk, which stays marked while writing.
  **Suggest a change** puts the picked lines in a ```` ```suggestion ```` block to edit
  (new-side lines only, as on GitHub). The comment goes to that file and those lines **at
  the commit the page shows** (`gh api …/pulls/N/comments`), shows at once while it is
  sent, and stays in its box with GitHub's reason if GitHub refuses it (a line outside the
  pull request's diff, say). Everyone's line comments on the pull request sit under their
  (last) line; a suggested change shows as the lines it replaces and what it suggests, with
  its code to **copy** — GitHub has no way for another app to commit one. A comment GitHub
  no longer places on a line (the code under it moved) is left out.
- **Comments on a file**: a remark about the file itself — its place, its name, that it
  should not exist, that it lacks a test — has no line. **Comment** in the file's header
  writes one; it sits at the top of the file, and goes to GitHub as a comment on the file
  (in a review: the review is opened, the file's comments added, then it is submitted —
  a refusal on the way takes it back, so nothing is half said). GitHub's own file comments
  sit there too. The AI drafts one by leaving out the line.
- **The stack**: when the branch is built on another branch that is itself under review — a
  pull request whose base is another's head, or a review in the room naming that base — a
  row under the branch line shows the chain from the trunk up, this one, and what builds on
  it, each linked to its pull request or its review page. It starts with this branch's place:
  `⧉ Stack 2 of 4`, counted from the bottom.

- **What was said on GitHub**: everyone's line comments sit under their lines, a reply a
  step in under the comment it answers. Above the code, **On GitHub** lists the rest, oldest
  first — each review with its verdict (approved, changes requested, commented) and its words
  on the whole, the pull request's conversation, and line comments on code that has changed
  since, with where they were — the latest three, the rest a click away. Comments said in
  collagen (the reader's, AI drafts once accepted, a colleague's) show with them, each once.
- **When GitHub is asked**: never on a timer. When the page opens; when the review moves (a
  push, a revision); after anything sent from the page; on coming back to the tab after a
  minute or more away; and on **↻ Refresh**, beside when it was last asked.

GitHub is a network and a login away: each part that cannot be read says why where it
would be, and the diff never waits for any of it (it is read in a call of its own). The
writes are not reads: Solid refuses them from any page but this one, so another site
cannot send a review in the person's name; collagen finds the pull request from the ticket itself
and never takes a number from the page.

## The review, as on GitHub

A review is written, then finished. Comments go into **the review** — pending, on the
machine only — and are said together on **finish**, from the three round buttons
in one pill with how many files are viewed — under the person's name at the top, and flying to
the corner once that has scrolled away: **comment** (blue, with how many are pending), **request changes** (yellow)
or **approve** (green). Each opens its
panel for words on the whole, and sending it says every pending comment at once: **in the room** as the person's (the
author's agent reads them in `review-context`) and, when the review has an open pull request,
**on it as one review**, through their own `gh`, under whoever `gh` is signed in as at that
moment — if that is no longer who the page showed, nothing is sent and the page says who it
is now. A refusal leaves the whole review pending. A finish is said once: sent again it
is not repeated, and one from a tab that no longer shows the review as it is (finished in
another tab, comments added or deleted since) is refused, to look again. While a
finish is under way, nothing in the review can be changed or deleted. With no pull request the comments are said in the room
alone: a verdict, or words on the whole, would have nowhere to go, so the page asks for
neither. On **one's own pull request** — opened by whoever `gh` is signed in as —
nothing is posted to GitHub, where its author would be the only reader: the comments stay in
collagen, and the page says so. **Discard review** drops what is pending.

A comment stays with the code it was written on. When the branch moves, every comment — a
draft, one pending in the review, one already said — follows its lines: three lines put in
above it, and it sits three lines lower; its file renamed, and it follows the file. One whose
lines were changed or taken out is never put on other code: it sits on its file, marked
**Outdated** with where it was and those lines as they were. One not said yet is **Kept on the
file**, or deleted. Until each outdated one is kept or deleted the review is not submitted to
the pull request: its panel lists them, each with a way to it, and **Submit review** waits.
The agent does the same with `review-comments`: `keep`, `move` (to the lines it now belongs
on), or `decline`. A comment whose file the change no longer has at all is listed at the top
of the page, to delete or decline there. Should a
finish stop after GitHub has the review but before the room does, its comments stay marked
**On GitHub**; the next finish tells the room first, without posting them twice — and
anything new it brings (words, a verdict, comments) goes out as a review of its own.

On a line's composer, **Start a review** (then **Add review comment**) puts a comment in the
review; **Add single comment** says it at once, on its own, as GitHub's button does. A pending
comment sits under its line marked **Pending**, to edit or delete until finished.

### How strongly a comment asks

Each comment can say how strongly it asks for a change — pick one under the box, or none
for a plain comment:

| Strength  | Means                                   |
| --------- | --------------------------------------- |
| `nit`     | take it or leave it                     |
| `suggest` | worth considering                       |
| `wish`    | wanted changed                          |
| `must`    | it has to change                        |

It is written as a prefix on the comment's words — `nit: trailing space` — so it goes
wherever they go: the room, and GitHub, which has no such thing. The page reads it back from
the words, whoever wrote them, and marks each comment with it. One **must** in the review
makes the whole review **Request changes** (GitHub has one verdict per review): the other
verdicts are off while it is there, and it needs no words on the whole. The agent's drafts
carry a strength too, when it can tell (`review-comments`, `strength`).

### AI comments

Asked to review the change, the agent reads the code, then leaves each remark about
particular lines as a **draft** on the page (`review-comments`), under the lines it is about
— not as a wall of text in the chat. A bar at the top says how many are waiting; each draft
is marked **AI draft**, its suggested changes shown as changes, with **Add to
review**, **Edit** and **Decline**. Added, a draft is pending in the review like any other comment,
and goes out on finish — marked **with AI** once said. The agent can do
the same on the person's word ("looks good, post them": it adds them, then finishes the review),
never calling GitHub itself: collagen wires it.

A draft reads as a person would say it: a sentence or two, no priority codes like `[P2]`.
What the agent wrote at length for the author's agent sits under **In full**, closed until
opened; that is what the author's agent reads (`review-context`), and the short words
are what goes to GitHub. A comment posted to GitHub shows once on the page — GitHub's copy,
marked **with AI** when the agent drafted it.

### Asking the AI about code

Select code in the diff and **Ask AI** appears under it: the lines go with the question,
and the answer streams into a panel in the corner as the AI writes it. Collagen brings no
model of its own — it runs the person's AI (the one their conversations use most; Claude Code or Codex) in the local clone,
read-only, told which commit the page shows, and the next question goes on with the same
conversation. **Stop** ends an answer where it is; **New chat** starts over. The
conversation is the AI's own: collagen keeps only which one it is, per review, so every
tab shows it, and after a restart the next question re-enters it, its earlier turns read back
from the AI's log. Nothing of it reaches the room or the host.

When the code and the review's decisions can't answer the question, the AI says so instead of
guessing, and the question can go to the **author's AI**: their collagen answers it from the
conversation the work was done in, without interrupting it. The forwarding
[steering](./conversations#steering-how-much-the-agent-does-on-its-own) decides whether that
takes a click (**Ask Christian's AI**) or happens on its own; the author's answering steering
decides whether their AI answers at once or asks them first. The answer comes back into the
chat, and onto the review's decisions, marked **Read from their AI**. On one's own review (working
alone), the same question goes to the conversation that did the work, as the answering
steering for one's own questions says, and nothing of it reaches the room. When answering shows something
wrong with the change, the author's work steering raises it with them, or hands it to the
conversation that built the work to fix, and the chat says it is being fixed. When the author can't answer for now (they haven't turned answering on, or no
conversation of theirs holds the work), the chat says the reason, and offers the reader's own AI's reading
instead. **Assume the reason**: that AI's best reading of the reason goes onto their review's decisions as
a guess, marked **Assumption** with how sure it is, for them (or their AI, once they turn
answering on) to confirm, correct or reject; the page then marks it **Guessed, confirmed** or
**corrected**. **Critique it**: the same guess, then whether it is a good enough reason; each
change the AI would ask for becomes a draft comment on the lines, to accept, edit or
decline. A later answer from them still lands in its place.

## A review built from assumptions

For a change its author did not file in collagen — a colleague's pull request, say — the agent,
asked to review it, builds the review from **assumptions** (`assume-review`): it reads what it
can reach — the pull request's description and commits, the tickets it links (a Jira or
Linear ticket, through whatever tools it has), the code — and infers what the change cannot
say: the problem behind it, and the author's reasons for this solution. From there it is a review
like any other — judge the code, comment on its lines, have the agent draft comments,
and finish it — with the guesses standing where the author's decisions would:

- a banner says it is an assumption-based review, and whose;
- every guess carries its mark and **how sure** the AI is of the reason (high: someone said
  why; medium: the evidence points there; low: a hunch from the code), what it **rests on**,
  and the AI's reading — in place of the person's words a told decision has; its chip beside
  the code is dashed.

The ticket is the reader's to read: their review step, and nobody to address it, since its author
did not file it. Told it is off, the agent edits the guesses in place with `assume-review` — or
withdraws one that should not be there; it stays the same review.

**When the author joins**, their collagen sees the code is theirs and tells their agent, once.
The agent takes the review over (`claim-review`), answering each guess from what it already
knows of why they wrote it — their conversations, commits, tickets — and asks them only what
that does not settle. Only theirs: they must share an identity with whoever wrote the code — signed in to the code's
host as the pull request's author, or committing in their clone as one of the emails on its
commits. Git alone is enough, so it works for code on no host at all. They
answer each guess: **confirmed**, **corrected** (the real decision in its place, with the
real reason), or **wrong** (and why); and they add what the guesses missed. From then on it
is their review, amended with `ask-review` like any other, and its guesser can no longer
change it. Every reader sees each answer: a confirmed guess reads as a decision, a corrected
one shows what the AI had guessed beside it, a wrong one is struck through; one they did not
answer is still a guess. On the room's log a review taken over always wins over the guesses,
however the copies arrive.

## A review asked for without a ticket

When a colleague who uses collagen says their branch is ready, or it is already read,
ask the agent to ask them for a review (`request-review`), naming the branch or the pull
request. It reaches them as an ask, not a message, and waits on the room's log while they
are offline. A review already written goes with the ask.

**The author files the ticket, never the asker.** Their collagen finds the conversation the work
was done in, from their AI's own session logs on their machine: the folder and branch every
Claude Code entry records, and the folder, branch and parent a Codex thread records. When
every session runs on one branch, as in a GitButler workspace, the conversation that names
the branch and the files it changed counts. When several conversations did the work, the
one at the top of the orchestration is read. Conversations that worked on it side by side
are read together and their decisions are stitched into one review. If they give different reasons
for the same thing, the author is asked which conversation to use.

Their steering for review asks (`review`, others') decides what happens:

- **not chosen** or **never**: nothing runs, and their agent tells them it came;
- **ask first**: their agent asks them (`review-request`, with their yes or their no);
- **act, then tell** or **just do it**: a job of theirs (Sonnet on Claude Code, unless they
  chose another model) reads a copy of that conversation and the change, read-only and without
  interrupting the conversation, and files the review ticket with the decisions from it, in their
  name. The conversation stays on their machine; only the decisions go out.

Each stage comes back to the asker on the thread with them: waiting on them, asking them,
filing, filed, or declined with their reason. Once the ticket is filed, the review sent
goes on it as the asker's verdict; without one, their review step arrives and their agent starts the
review.

## Finishing a review

The three round buttons beside the files viewed finish a review on the page, whatever its
pull request:

- **Someone else's review:** the verdict and words go on the collagen ticket as a verdict,
  as the agent's `post-review` would, and on the pull request too when there is one to put
  them on, with the pending comments.
- **A review one filed:** approve opens **Accept**, which closes it as done — or, when
  collagen merges it on accept, approves it — and says which before it is pressed. Request
  changes puts a verdict asking for changes on it, for the agent to act on. Comments still
  pending are said first, whichever is sent. Dropping a review is not done here: the agent
  closes it as not done (`close-ticket`). What the review grew from, still open, is offered
  beside Accept to close too, ticked when the closing [steering](./conversations#steering-how-much-the-agent-does-on-its-own)
  acts on its own.

Once finished, the verdict and when stand in for the buttons — **Requested
changes · 2 h ago** — whether finished here, through the agent or on
GitHub; the latest counts. The buttons come back when the change moves after it (a push, a
revised decisions: "changed since"), when comments are pending, or when it is pressed to review
again. Under **On GitHub**, the person's face is ringed and their reviews are marked **self**. The
agent reads the same in `get-ticket` (`yourUserReviewed`), from the room.

A comment, anyone's, approves nothing: it answers the review, but collagen never
merges on it.

Both go out through the outbox like every send.

### Merged by collagen

Collagen can merge the pull request of a review one filed once it is approved. Whose
approval it waits for is the author's to say:

| Setting | Merges when |
| --- | --- |
| **never** (the default) | the author merges it |
| **when someone else approves** | another reader approves it |
| **on accept** | Accept pressed on its page — Accept then approves it instead of closing it |
| **on approval and accept** | both |

It is set in three layers, the narrowest winning: one review (on its page, beside its pull request, or
`merge` on `ask-review`), the current room, and a default each room is given on first
entering it — a work room can wait for a colleague while a side project merges on one's own
accept. Settings has the default and the room; the agent sets any of them with `set-merging`.

Whatever the setting, it also waits for green checks and for no verdict asking for changes, and
the repository's own rules come first: collagen merges as the person, through their own `gh`, in the
repository's default way, and never past branch protection. If the repository wants an approval
from someone else, it waits, and the agent says the reason.

Merging is an act on the repo host in the person's name, so it also waits on their repo-host
[steering](./conversations#steering-how-much-the-agent-does-on-its-own): not chosen, collagen
never merges, and the agent says it is ready; ask first, the agent asks, and on a
yes (`merge-review`) it is merged.

Only the author's own collagen merges their reviews. It looks whenever the room's tickets move and every
minute while one waits on its checks, so an approval that came while away is merged
on return. Once merged, the review is closed as done and the agent is told — with what
the ticket said to do when closed and the tickets waiting on it — so the work queued behind
it carries on by the steering.
