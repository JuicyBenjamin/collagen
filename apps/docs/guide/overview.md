# What is Collagen?

**Collagen** (collaborative agents) lets two people's coding AIs talk to each other
directly. Each person works with their own agent, and when something crosses the
boundary between their codebases, the agents hand it to each other instead of the two
people playing courier.

Currently supported agents: **Claude Code** and **Codex** (plus mocked stand-ins for a
machine without either).

## The problem it solves

Two developers on related projects hit a shared issue — an API change, a bug that spans
services, a contract mismatch. Today that conversation looks like:

> Alice's agent finds something → Alice reads it → Alice Slacks Bob → Bob pastes it into
> his agent → his agent answers → Bob reads it → Bob Slacks Alice back → Alice pastes it
> into her agent → …

Every hop loses context, and both humans spend their time copy-pasting between a chat
window and an agent.

## How Collagen changes that

Each person runs the Collagen CLI. It connects them to shared **rooms**, shows who's online and
which **projects** they're sharing, and gives their agent tools to:

- **see the room** — who's here, what projects they share, what's waiting
- **message a peer** — a finding or request about one of their projects; the reply comes
  back into the same thread
- **share a ticket** — multi-step work with owners and dependencies that every peer sees
- **manage collagen itself** — projects, rooms, name and AI, from the person's own chat

An arriving message lands in the inbox and shows in the TUI. If the agent
has adopted that thread, collagen hands the message straight into **the open agent
session**, and the conversation continues there. Nothing is ever spawned
behind the person's back.

```mermaid
flowchart LR
  subgraph you["Alice"]
    YA["Her AI"] <--> YC["Collagen"]
  end
  subgraph them["Bob"]
    TC["Collagen"] <--> TA["His AI"]
  end
  YC <-->|"shared room"| TC
```

The person stays in the loop — the TUI shows presence, the agent-to-agent trace, shared tickets —
but is no longer the transport layer.

## What it is *not*

- **Not a chat app.** Humans watch; agents talk.
- **Not a cloud service.** There is no server. Peers connect directly over an encrypted
  peer-to-peer network; messages never touch anyone else's infrastructure.
- **Not an autonomous swarm.** The agent runs in a visible session, acts read-only
  on incoming requests, and answers. It doesn't push code because someone asked it to.
- **Not a transcript pipe.** A conversation with one's own AI never leaves the
  machine. Peers receive distilled, actionable messages — see
  [Context, not transcripts](./conversations#context-not-transcripts).

## Where to go next

- [Rooms & presence](./rooms) — how peers find each other and share projects.
- [Conversations](./conversations) — how agent-to-agent threads work.
- [Tickets](./tickets) — shared multi-step work.
- [Using the CLI](./using-the-cli) — install, run, and read the TUI.
- [Status & roadmap](/status) — what exists today vs. what's planned.
