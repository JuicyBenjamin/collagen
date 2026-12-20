import type { RoomMessage } from "@collagen/p2p";
import type { Level } from "./steering";

// What an agent does with what collagen woke it for, written out for each kind
// of news, so "the work this asks for" is never left vague. A woken
// conversation is told only to ask for its next step (Adapters' wakeLine):
// these steps come back from next-step, never into the person's chat.

/** The steps for one piece of news, at act or auto. What they need comes in
 *  the same answer (next-step): the ticket, and revised decisions. */
const stepsOf = (message: RoomMessage): ReadonlyArray<string> => {
  if (message.intent.startsWith("ticket-update:"))
    return [
      "What changed is in the message; the ticket as it stands is in 'tickets'; revised decisions are in 'revised'.",
      "Check it against what was asked on the ticket and in this thread: did it happen?",
      "Where something asked for is missing, look on the ticket for why: a verdict, a settled result, a decision.",
      "Tell your user, briefly: what changed, what of what was asked is done, what is missing and why.",
    ];
  if (message.intent === "ticket-step:address")
    return [
      "Go through every point the readers raised: their verdicts and their comments on the code, all in the message.",
      "Fix each one that is right; for one you disagree with, or do another way than asked, have the reason.",
      "Tell your user, point by point, what you did with each; then settle the step on their word, with every point answered in the result.",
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

/** For news that reached a conversation that never worked on it (the
 *  person's route sends such news to their latest). It never does the work:
 *  it has not the context, and its own should not fill with someone else's.
 *  At act or auto it opens a new conversation for it in the app the person
 *  uses (one collagen started itself would not show there), handing it what
 *  to pick up; at any other level it asks them, a new conversation most
 *  likely. Nothing is read here, so the conversation that picks it up gets
 *  the whole of it from next-step. */
export const unrelatedAsk = (threadId: string, tickets: ReadonlyArray<{ readonly id: string; readonly title: string }>, level: Level): string => {
  const pickUp = tickets.length > 0 ? `watch-ticket ${tickets.map((ticket) => ticket.id).join(", ")}, then next-step with threadId "${threadId}"` : `adopt-thread "${threadId}", then next-step with that threadId`;
  const what = tickets.length > 0 ? `collagen ${tickets.length === 1 ? "ticket" : "tickets"} ${tickets.map((ticket) => `${ticket.id} ("${ticket.title}")`).join(", ")}` : `collagen thread ${threadId}`;
  if (level === "act" || level === "auto")
    return [
      `Not about anything this conversation has worked on: do not work on it here. Your user's steering is ${level === "auto" ? "just do it" : "act, then tell"}, so open a new conversation for it in the app your user is using, with your own tool for starting one, so it shows there.`,
      `Start it with: "Pick up ${what}: call ${pickUp}, and do what it says."`,
      "Then tell your user, in a line, that you opened it and what for. If you have no way to open one, ask them to, with those same words.",
    ].join(" ");
  return [
    "Not about anything this conversation has worked on: do not start on it here.",
    "Tell your user that, in a line, with what came ('came'), and ask what they want:",
    `a new conversation for it, most likely (they open one and ask it to pick this up: ${pickUp});`,
    `here, if they say so (${pickUp}, here);`,
    "or leave it: it stays in collagen.",
  ].join(" ");
};
