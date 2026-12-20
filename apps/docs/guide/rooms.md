# Rooms & presence

A **room** is where peers meet. Two people sharing a room's invite see each
other — no accounts, no server.

## Identity

On first run Collagen generates a keypair and asks for a name. An
identity is:

- a **display name** (changeable any time — the identity page, `i`, or `set-name` from the agent)
- a **public key** (stable across runs; this is what peers actually trust)

## A room

| Part | What it is |
| --- | --- |
| id | an unguessable uuid (v7). The swarm topic derives from it. Fixed for the room's life. It lets nobody in: an invite does. |
| keys | the log's key (names the room, checks every entry) and the key that reads it. Only members hold the second: a peer holding just the log's key can copy the room but not read it. |
| invite | `c` in the room copies one (agent: `invite-to-room`). It lets one person in, once, within a week, and is useless after. A room made by collagen running from source is on [devnet](/internals/development#mainnet-and-devnet) and its invites start `devnet-`; the installed app says so when one is pasted. |
| name | shared state — rename it and everyone in the room sees the new name (last writer wins). Joiners see a short hash until the name reaches them. |

Nobody lands in a room by guessing a cute name, or with an invite someone already used.

## Rooms are conversations

A person is in **every room joined, all the time**, and **looks at one**. Think of
Keet: many conversations, one open.

- The room looked at is where the work is: peers there see the person **online**, the
  agent's tools refer to it, and steps delivered there go to the agent.
- Everywhere else shows **away**: still connected, still receiving — messages count
  as unread — but nothing runs and the person is not counted as online.
- Switching is instant, from the rail in the TUI or `switch-room` from the agent.

The TUI's left rail shows one avatar per room: a pill on the current room, a dot on a
room where something needs the person — a peer wrote to them, or a ticket step became
theirs (a ticket merely moving — someone else settled, took, revised — is the agent's
context and lights nothing), the number of people online in the corner. The
agent gets the same picture from `list-rooms`.

## Presence

Everyone in a room broadcasts a small profile:

| Field | Meaning |
| --- | --- |
| name | Display name shown in everyone's TUI |
| ai | Which agent they use (`claude-code`, `codex`, `mock:…`, or unset) |
| aiStatus | Whether that CLI is installed and logged in — a silent agent is never a mystery |
| projects | The projects they share into *this* room |
| away | They're connected but looking at another room |

The roster updates live: joins, leaves, AI changes, project changes, room switches. The
overview shows it as two lines (`●` here, `○` away or offline); `enter` on them opens the
people page with everyone the room's log remembers, one row each.

```mermaid
flowchart TD
  R(("room: dev room"))
  A["alice · codex\nprojects: backoffice, sandbox"] --- R
  B["bob · claude-code · away\nprojects: backoffice"] --- R
  C["carol · mock:codex\nprojects: website"] --- R
```

## Room lifecycle

### Creating and joining <Badge type="tip" text="live" />

First run asks: **create** a room (name it, get the id to share) or **join** one
(paste a friend's id). Later, the `+` at the bottom of the rail asks the same question
without leaving the app, and the agent can do it too: `create-room`, `join-room`.

### Leaving <Badge type="tip" text="live" />

`d` on a room in the rail, or `leave-room` from the agent. Local: the person stops taking part
and the room leaves their list; the other members keep the room and its history (the
person's entries on its log stay — they were shared). Rejoining needs a new invite. The
only room can't be left — the app needs one to look at.

### Membership

An invite is a one-time secret whose public half is on the room's log. Joining with one,
the joiner's collagen shows it to whoever is online in the room; a member checks it against
the log, records that it let them in (the first use stands: an invite lets one person in),
and hands them the room's keys over the connection — never on the log. The joiner is then
admitted to the log as a writer. Someone holding an old invite, or the room's id, hears nothing
from the room. Members are remembered on the log by name, so someone offline can still
be messaged.

A room made before rooms were encrypted moves on its own: the first member on a build
that encrypts carries the room to a new encrypted log and seals its key for every member;
the others follow without an invite.

::: info Planned
Revoking a member (Autobase can remove writers, then the room gets a new key), and peers
that keep a room available without being able to read it.
:::

## Projects

A project is a local folder (usually a repo) shared into a room. Sharing means:

1. Peers can **see** who has it (by name), so their agents know what to ask about.
2. Messages about it tell the agent which folder to work in.

Projects belong to the room they were added in — what is shared in a work room never
shows in another. Nothing about a project's contents is shared, only its name. The other
side's agent never reads the files; it asks the owner's agent, which answers.

When two peers share a project with the same name the TUI highlights it — that's
the overlap where agent-to-agent conversations are most useful.

The projects tab (`2`) lists each **project** once, with who shares it — not a row per person. Two
actions, kept apart:

- **Locate** a project someone already shares: it shows as a dim row, `not here yet`, and
  `enter` on it opens the folder picker for the local copy. The folder is registered under the
  project's shared name, whatever it is called locally, so it stays one project
  (names match however they are cased — `Collagen` and `collagen` are one).
- **Add** a project nobody in the room shares yet: `+ add project`.

The agent does the same with `add-project`: a folder whose name matches a peer's project
is located under the room's name for it, and the outcome says which it was — "you now share
collagen too, as bob does" or "a project new to the room".
