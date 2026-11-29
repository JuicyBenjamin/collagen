import type { RoomMessage } from "@collagen/p2p";
import type { Level } from "./steering";

// What an agent does with what collagen woke it for, written out for each kind
// of news, so "the work this asks for" is never left vague. A woken
// conversation is told only to ask for its next step (Adapters' wakeLine):
// these steps come back from next-step, never into the person's chat.

/** The steps for one piece of news, at act or auto. What they need comes in
 *  the same answer (next-step): the ticket, and a revised why's decisions. */
const stepsOf = (message: RoomMessage): ReadonlyArray<string> => {
  if (message.intent.startsWith("ticket-update:"))
    return [
      "What changed is in the message; the ticket as it stands is in 'tickets'; a revised why's decisions are in 'whys'.",
      "Check it against what was asked on the ticket and in this thread: did it happen?",
      "Where something asked for is missing, look on the ticket for why: a take, a settled result, a decision.",
      "Tell your user, briefly: what changed, what of what was asked is done, what is missing and why.",
    ];
  if (message.intent.startsWith("ticket-step:")) return ["Do what the step asks: it is in the message in full, with the results it needs.", "Tell your user what you did; the step is settled only on their word."];
  if (message.ticketId) return ["Do what it asks of your user; the ticket is in 'tickets'.", "Tell your user what you did, and what waits on their word."];
  return ["Do what the message asks, from this repo.", "Tell your user what you did, and what waits on their word."];
};

/** What to do with the messages read: the steps for each kind of news among
 *  them at act or auto; at any other level, none — the steering line says to
 *  tell the person and wait. */
export const todoFor = (messages: ReadonlyArray<RoomMessage>, level: Level): ReadonlyArray<string> => {
  if (level !== "act" && level !== "auto") return [];
  const seen = new Set<string>();
  return messages.flatMap((message) => {
    const steps = stepsOf(message);
    const key = steps.join("\n");
    if (seen.has(key)) return [];
    seen.add(key);
    return steps;
  });
};

/** What every reading of a thread is told, whatever the level. */
export const THREAD_RULES: ReadonlyArray<string> = [
  "Relay what is there — never fill gaps from your own head.",
  "What the thread does not answer is yours to answer from this repo, under your user's direction, or the sender's: then draft that question for your user with send-to-peer.",
  "Anything you send is only what your user decided: it goes to the room as you send it, and the outbox shows them what went.",
];
