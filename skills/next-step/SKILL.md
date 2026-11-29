---
name: next-step
description: Use when writing or changing anything collagen tells an AI — a tool's answer, a tool description, a wake into a conversation, a delivery, a step, an error — or anything an AI calls to learn what to do. Collagen knows what it asked for and what comes after it: each answer carries the next step and what that step needs, at the person's steering, so the AI never calls back to ask. Fewer tool calls, never everything at once.
---

# Collagen knows the next step

Every tool call an AI makes costs tokens and time, and every answer fills its
context. A loop of "what now?" calls is how a session gets slow, expensive and
lost. Collagen is the brain: when it wakes an AI, hands it a step or answers
its call, it already knows what it asked for, so it also knows what comes
next. It says so in the same answer.

## The rules

1. **The answer collagen sent it to carries the next step.** When collagen
   asks an AI to act (a wake, a step), the call it names answers with what
   to do now, written out for this kind of thing: never "do the work this
   asks for", always the steps.
2. **And what that step needs.** If the next step works on a ticket collagen
   just told the AI about, that ticket is in the answer. `get-ticket` stays
   the way to read any other ticket, or more of this one, when the AI or its
   person wants it.
3. **Steering decides the instruction, where collagen answers.** The person's
   level changes what the answer tells the AI to do (`lib/steering.ts`):
   ask first and never say tell the person and wait; act then tell and just
   do it give the steps. Never for the AI to look up, and never in the
   person's chat.
4. **A wake gets a chat acting again.** It is one line in the chat: what
   came, and the one call that answers it (`wakeLine` → `next-step`), the
   same at every level. That answer holds the rest, and the AI acts on it as far as the
   steering allows. A wake that leaves the AI doing nothing has failed,
   however short it is.
5. **For the chat that called.** Many agents run at once. An answer holds the
   calling conversation's own threads and tickets (`readerNow`), never
   another agent's.
6. **One tool, one job.** `next-step` says what to do now; `get-messages`
   reads a thread; `get-tickets` lists open tickets in short; `get-ticket`
   reads one in full. The next step gets its own tool, never a side job of a
   reading tool: a change meant for one must not change what another does.
   When a new kind of next step is needed, it goes in `next-step`
   (`lib/wakeSteps.ts`).
7. **Only what the next step needs.** Folding everything into every answer is
   the opposite mistake.
8. **Fewer calls, never less done.** A change that saves calls but leaves the
   AI not acting, or the person seeing more, is a regression.

## Bugs this would have caught

- A ticket update dropped the whole instruction block into the person's
  chat on every wake, and at act or auto the AI stopped at one line: it was
  only told it "may do the work this asks for", and nothing said what the
  work was.
- The fixed wake's steps still sent the AI to `get-ticket` for the ticket
  collagen had just told it about: one more call for what was in hand.
- The steps were then put into `get-messages`, so reading a thread also
  meant being told what to do: two jobs in one tool. They are `next-step`'s.
- `get-tickets` once returned every ticket with all of its information,
  closed ones too: every call paid for all of them. It now lists the open
  ones in short, and `get-ticket` reads one in full.

## Checklist

- [ ] Does every answer an AI gets end with what to do next, for this kind of thing?
- [ ] Is what that step needs in the same answer, not behind another call?
- [ ] Is the instruction the person's steering level, applied here, never in their chat?
- [ ] Is a wake one line and the same at every level?
- [ ] Is it only the calling chat's own threads and tickets?
- [ ] Does each tool still do its one job, and only that?
- [ ] Is the answer only what the next step needs, not everything there is?
- [ ] Does the AI still act, as far as the steering allows, after the change?
