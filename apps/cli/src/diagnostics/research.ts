import { homedir } from "node:os";
import { Effect, Schema, SubscriptionRef } from "effect";
import { encode as toToon } from "@toon-format/toon";
import { visibleTo } from "@collagen/p2p";
import { investigationOf, JOB_LABEL } from "../lib/jobs";
import { sameName } from "../lib/names";
import { diagnostic } from "./registry";

/** Need more info: a research job on a ticket, run by the person's AI. */
export const research = diagnostic<{ readonly ticketId: string; readonly ask?: string; readonly goals?: ReadonlyArray<string> }>({
  id: "research",
  title: "need more info",
  summary:
    "Start a research job on a ticket (a plan, a proposal, a bug or an investigation) that needs more info: collagen runs your user's preferred AI, with the model they chose for research (for an investigation, the one they chose for investigations), in the background — it reads the ticket and the thinking behind it, looks into it (the project's code, read only, and the web) and posts what it found, and its questions for your user, as one verdict on the ticket. Jobs run one at a time unless your user allows more; the rest wait in line (jobs lists them). It runs their AI in their name, so it follows their steering for running their AI. 'ask' is what they want to know, in their words. On an investigation it is a run per group of its goals, one by one or all at once as its pace (or your user's setting) says; 'goals' (ids from review-context) runs only those.",
  params: Schema.Struct({ ticketId: Schema.String, ask: Schema.optional(Schema.String), goals: Schema.optional(Schema.Array(Schema.String)) }),
  fromContext: (context) => (context.ticketId ? { ticketId: context.ticketId } : null),
  run: ({ ticketId, ask, goals }, context, { rooms, jobs, state, me }) =>
    Effect.gen(function* () {
      const handle = (yield* SubscriptionRef.get(rooms.handles)).find((candidate) => candidate.id === context.roomId);
      if (!handle) return "failed: that room is gone";
      const all = yield* SubscriptionRef.get(handle.room.tickets);
      const ticket = all.get(ticketId);
      if (!ticket || !visibleTo(ticket, all, me)) return `failed: no ticket ${ticketId} — check get-tickets`;
      if (ticket.kind !== "plan" && ticket.kind !== "proposal" && ticket.kind !== "bug" && ticket.kind !== "investigation") return `failed: research is for a plan, a proposal, a bug or an investigation; this is a ${ticket.kind}`;
      // it looks at the project's own code, where this machine has it
      const project = ((yield* state).rooms[context.roomId] ?? []).find((candidate) => sameName(candidate.name, ticket.project));
      const investigation = ticket.kind === "investigation" ? investigationOf(ticket, yield* SubscriptionRef.get(handle.room.reviews)) : undefined;
      return yield* jobs.research({ roomId: context.roomId, ticket, cwd: project?.path ?? homedir(), ...(ask ? { ask } : {}), ...(investigation ? { investigation } : {}), ...(goals && goals.length > 0 ? { goals } : {}) });
    }),
});

/** What collagen is running for the person, and what waits. */
export const jobsList = diagnostic<Record<string, never>>({
  id: "jobs",
  title: "jobs",
  summary: "The jobs collagen runs your user's AI for (research, a self-review, …): what is running, what waits in line, and what finished lately or was stopped — each with its id, ticket, AI and model, and what it cost.",
  fromContext: () => null,
  run: (_params, _context, { jobs }) =>
    Effect.gen(function* () {
      const views = yield* SubscriptionRef.get(jobs.views);
      if (views.length === 0) return "no jobs: nothing is running or waiting";
      return toToon({
        jobs: views.map((view) => ({
          id: view.id,
          state: view.state,
          job: JOB_LABEL[view.kind],
          ticket: `${view.title} [${view.ticketId}]`,
          ai: view.harness,
          model: view.model ?? "its default",
          cost: view.spent ? `${view.spent.costUsd !== undefined ? `$${view.spent.costUsd.toFixed(2)}, ` : ""}${view.spent.inputTokens} in, ${view.spent.outputTokens} out` : "",
          note: view.note ?? "",
        })),
      });
    }),
});

/** Stop a job collagen runs: by its id, or every one on a ticket. */
export const stopJob = diagnostic<{ readonly job?: string; readonly ticketId?: string }>({
  id: "stop-job",
  title: "stop job",
  summary: "Stop a job collagen runs your user's AI for: 'job' (an id from jobs), or every job running or waiting on 'ticketId'. One waiting leaves the line; one running is ended, and what it posted before stays.",
  params: Schema.Struct({ job: Schema.optional(Schema.String), ticketId: Schema.optional(Schema.String) }),
  fromContext: (context) => (context.ticketId ? { ticketId: context.ticketId } : null),
  run: ({ job, ticketId }, _context, { jobs }) =>
    Effect.gen(function* () {
      if (job) return yield* jobs.stop(job);
      if (!ticketId) return "failed: name the job, or the ticket";
      const on = (yield* SubscriptionRef.get(jobs.views)).filter((view) => (view.ticketId === ticketId || view.onTicket === ticketId) && (view.state === "queued" || view.state === "running"));
      if (on.length === 0) return "no job is running or waiting on that ticket";
      const said = yield* Effect.forEach(on, (view) => jobs.stop(view.id));
      return said.join("\n");
    }),
});
