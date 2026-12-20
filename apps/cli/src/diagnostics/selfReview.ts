import { Schema } from "effect";
import { diagnostic } from "./registry";

/** A self-review: a second AI of the person's reads a review they filed and
 *  posts its comments and verdict, marked as its own. */
export const selfReview = diagnostic<{ readonly ticketId: string; readonly said?: boolean }>({
  id: "self-review",
  title: "self-review",
  summary:
    "Start a self-review of a review your user filed: collagen runs a second AI of theirs as a job — the harness and model they chose for self-review, else one other than the AI that wrote the change — that reads the review as a reader's AI would (its decisions, Timeline, Visual and diff) and posts its comments and one verdict on it, marked as that AI's reading, never your user's word: changes asked, or nothing to change; it never approves. Changes asked wake the conversation that did the work, and next-step says what to fix. It follows their steering for self-review: at ask first the answer says to ask them; 'said: true' is their yes to this one. It shows in the jobs list, with what it cost, and stop-job stops it.",
  params: Schema.Struct({ ticketId: Schema.String, said: Schema.optional(Schema.Boolean) }),
  // on the ticket page, the person's own key is their word
  fromContext: (context) => (context.ticketId ? { ticketId: context.ticketId, said: true } : null),
  run: ({ ticketId, said }, context, { selfReview: service }) => service.request(context.roomId, ticketId, said === true),
});
