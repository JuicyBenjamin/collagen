import { Clock, Context, Effect, Fiber, Layer, Ref, Scope, SubscriptionRef } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { conversationKey, goalsOf, type JobKind, type OwnRun, type QueuedJob, type Ticket } from "@collagen/p2p";
import { investigationPrompt, JOB_LABEL, jobHarness, jobLimitOf, modelFor, paceOf, researchKind, researchPrompt, reviewerHarness, runsOf, type InvestigationRun } from "../lib/jobs";
import { allow, withRun, type Cause } from "../lib/steering";
import { withoutWorked } from "../lib/worked";
import { CliArgs } from "./CliArgs";
import { harnessFor, Harnesses, type Job } from "./Harness";
import { IdentityService } from "./Identity";
import { mcpServerName } from "./mcpAddress";
import { McpInfo } from "./McpInfo";
import { StateStore } from "./StateStore";

// Jobs: collagen running the person's AI for work of its own — researching
// a ticket that needs more info, filing a review someone asked of their
// work (steered by `review`, not `run`). Run with their preferred AI and the model
// they chose for the job, behind their steering (`run`), at most as many at
// once as they allow (one unless they say more), the rest queued in order.
// Every job shows while it waits and runs, and stays shown a while after,
// so what collagen does in their name is never out of sight. What is asked
// for and not yet finished is kept, so a restart picks the queue up again.
// An investigation is one run per group of its goals; one by one, each run
// waits for the one before it, so it reads what that one found.

/** A job as the person (and their agent) sees it. */
export interface JobView {
  readonly id: string;
  readonly kind: JobKind;
  readonly ticketId: string;
  readonly title: string;
  readonly harness: string;
  readonly model?: string;
  readonly state: "queued" | "running" | "done" | "failed" | "stopped";
  readonly queuedAt: number;
  readonly startedAt?: number;
  readonly endedAt?: number;
  /** what it last said, or why it failed */
  readonly note?: string;
  /** the room it works in */
  readonly roomId?: string;
  /** the room's ticket it works on, when `ticketId` names the ask it answers instead */
  readonly onTicket?: string;
  /** how far it says it is (job-progress): its step, of how many, what it is doing */
  readonly progress?: JobProgress;
  /** what it cost, once it is over and its AI said */
  readonly spent?: { readonly inputTokens: number; readonly outputTokens: number; readonly costUsd?: number };
}

/** How far a running job says it is. */
export interface JobProgress {
  readonly step: number;
  readonly of?: number;
  readonly doing: string;
  readonly at: number;
}

/** What every job is told: how to say how far it is, for the people waiting on it. */
const progressLine = (jobId: string, server: string): string =>
  `As you go, say how far you are with the ${server} job-progress tool, job "${jobId}": first {job, step: 0, of: how many steps you will take, doing: what you start with}, then after each step {job, step, of, doing: what you do next}. A few words each: the people waiting on this read it.`;

/** What someone asks for: research on a ticket, with what they want to know. */
export interface ResearchAsk {
  readonly roomId: string;
  readonly ticket: Ticket;
  readonly ask?: string;
  readonly cwd: string;
  /** whose doing it is: the person's own ask (the default), or another's
   *  investigation that reached them */
  readonly cause?: Cause;
  /** an investigation's brief (its question alone when absent) */
  readonly investigation?: InvestigationRun;
  /** only these of its goals (absent: all of them) */
  readonly goals?: ReadonlyArray<string>;
}

/** What a reading job runs (filing a review asked for, answering a question
 *  about one): what it answers (its id stands where a ticket's would), its
 *  prompt, where, and the folder of what it reads. */
export interface FilingAsk {
  readonly roomId: string;
  readonly requestId: string;
  readonly title: string;
  readonly prompt: string;
  readonly cwd: string;
  readonly reads: ReadonlyArray<string>;
  /** the room's ticket it works on, when the request is about one (a question about a review) */
  readonly onTicket?: string;
  /** whose ask it answers: another person's (a colleague's review ask or
   *  question), unless the person asked it of their own work */
  readonly cause?: "mine" | "others";
  /** the harness that wrote the work, for a job best run by another (a self-review) */
  readonly writer?: string;
}

/** The collagen tools a filing job may call: the decisions to read, the ticket to
 *  file, and the ask to answer when it cannot. */
const FILING_TOOLS = ["review-context", "ask-review", "review-request", "job-progress"];
/** The collagen tools an answering job may call: the decisions to read, and the
 *  question to answer. */
const ANSWERING_TOOLS = ["review-context", "review-question", "job-progress"];
/** The collagen tools a guidance pass may call: a note whole, and its verdict. */
const GUIDANCE_TOOLS = ["get-note", "guidance-pass", "job-progress"];
/** The collagen tools a self-review may call: the review to read, and its verdict to post. */
const SELF_REVIEW_TOOLS = ["get-ticket", "review-context", "post-self-review", "job-progress"];
/** The collagen tools each kind of job may call; absent, a research job's. */
const TOOLS: Partial<Record<JobKind, ReadonlyArray<string>>> = { filing: FILING_TOOLS, answering: ANSWERING_TOOLS, guidance: GUIDANCE_TOOLS, selfReview: SELF_REVIEW_TOOLS };

/** The steering a job answers to: an investigation's its own kind, a review
 *  asked of the person the review level, any other research the run level. */
const steeredBy = (kind: JobKind): "run" | "investigate" | "review" | "answer" | "guidance" | "selfReview" =>
  kind === "investigation" ? "investigate" : kind === "filing" ? "review" : kind === "answering" ? "answer" : kind === "guidance" ? "guidance" : kind === "selfReview" ? "selfReview" : "run";

/** How many of collagen's own job conversations are remembered. */
const JOB_CONVERSATIONS = 200;

/** How many finished jobs stay shown. */
const KEPT = 10;

export class Jobs extends Context.Service<Jobs>()("cli/Jobs", {
  make: Effect.gen(function* () {
    const store = yield* StateStore;
    const harnesses = yield* Harnesses;
    const mcpInfo = yield* McpInfo;
    const { profile } = yield* CliArgs;
    const { nameRef } = yield* IdentityService;
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    // jobs outlive the call that asked for them
    const scope = yield* Scope.make();

    // what was asked for before a restart waits again, first in line
    const kept = (yield* store.get).queuedJobs ?? [];
    const views = yield* SubscriptionRef.make<ReadonlyArray<JobView>>(
      kept.map((job) => ({ id: job.id, kind: job.kind, ticketId: job.ticketId, title: job.title, harness: job.harness, ...(job.model ? { model: job.model } : {}), state: "queued", queuedAt: job.queuedAt, ...(job.roomId ? { roomId: job.roomId } : {}), ...(job.onTicket ? { onTicket: job.onTicket } : {}) })),
    );
    const waiting = yield* Ref.make<ReadonlyArray<QueuedJob>>(kept);
    /** The jobs running now, to stop one. */
    const running = new Map<string, Fiber.Fiber<void>>();
    const name = mcpServerName(profile);
    /** A job is finished: it is no longer kept for a restart. */
    const letGo = (id: string) => store.update((now) => ({ ...now, queuedJobs: (now.queuedJobs ?? []).filter((job) => job.id !== id) }));

    const update = (id: string, change: (view: JobView) => JobView) =>
      SubscriptionRef.update(views, (all) => {
        const next = all.map((view) => (view.id === id ? change(view) : view));
        const finished = next.filter((view) => view.state === "done" || view.state === "failed" || view.state === "stopped");
        const dropped = new Set(finished.slice(0, Math.max(0, finished.length - KEPT)).map((view) => view.id));
        return next.filter((view) => !dropped.has(view.id));
      });

    /** Start what is waiting, up to the person's limit. */
    const pump: Effect.Effect<void> = Effect.gen(function* () {
      const state = yield* store.get;
      const busy = (yield* SubscriptionRef.get(views)).filter((view) => view.state === "running").length;
      if (busy >= jobLimitOf(state)) return;
      // the first in line that waits on no run still to finish
      const unfinished = new Set([...(yield* Ref.get(waiting)).map((job) => job.id), ...(yield* SubscriptionRef.get(views)).filter((view) => view.state === "running").map((view) => view.id)]);
      const next = yield* Ref.modify(waiting, (queue) => {
        const at = queue.findIndex((job) => job.after === undefined || !unfinished.has(job.after));
        return at === -1 ? ([undefined, queue] as const) : ([queue[at], [...queue.slice(0, at), ...queue.slice(at + 1)]] as const);
      });
      if (!next) return;
      const view = (yield* SubscriptionRef.get(views)).find((candidate) => candidate.id === next.id);
      const harness = view ? harnessFor(harnesses, view.harness) : undefined;
      const gate = allow(state, steeredBy(next.kind), next.cause ?? "mine", true, next.roomId);
      if (!view || !harness || "held" in gate) {
        yield* update(next.id, (failed) => ({ ...failed, state: "failed", note: "held" in gate ? gate.why : "its AI is gone" }));
        yield* letGo(next.id);
        return yield* pump;
      }
      yield* update(next.id, (started) => ({ ...started, state: "running", startedAt: Date.now() }));
      const fiber = yield* Effect.forkIn(
        Effect.gen(function* () {
          const url = yield* mcpInfo.awaitUrl;
          // an investigation's run is told its goals as they are now
          const prompt = next.kind === "investigation" && next.goals ? investigationPrompt({ id: next.ticketId, title: next.title }, next.goals, next.ask, yield* SubscriptionRef.get(nameRef), name) : next.prompt;
          const tools = TOOLS[next.kind];
          const job: Job = { prompt: `${prompt}\n\n${progressLine(next.id, name)}`, cwd: next.cwd, server: { name, url }, ...(next.model ? { model: next.model } : {}), ...(tools ? { tools } : {}), ...(next.reads ? { reads: next.reads } : {}) };
          const done = yield* withRun(gate.go, harness.runJob(job)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner));
          yield* letGo(next.id);
          // the job's own conversation is over: it never hears news of the ticket
          // and it is never taken for the person's own work
          if (done.conversation) {
            const ran = done.conversation;
            const key = conversationKey(ran);
            yield* store.update((now) => ({ ...withoutWorked(now, ran), jobConversations: [...(now.jobConversations ?? []).filter((had) => had !== key), key].slice(-JOB_CONVERSATIONS) }));
          }
          const at = yield* Clock.currentTimeMillis;
          if (done.spent) {
            const run: OwnRun = { at, harness: harness.id, why: view.kind, level: gate.go.level, ...done.spent };
            yield* store.update((now) => ({ ...now, ownRuns: [...(now.ownRuns ?? []), run].slice(-1000) }));
          }
          const spent = done.spent ? { inputTokens: done.spent.inputTokens, outputTokens: done.spent.outputTokens, ...(done.spent.costUsd !== undefined ? { costUsd: done.spent.costUsd } : {}) } : undefined;
          yield* update(next.id, ({ progress: _progress, ...ended }) => ({ ...ended, state: done.ok ? "done" : "failed", endedAt: at, ...(done.said ? { note: done.said.slice(0, 300) } : {}), ...(spent ? { spent } : {}) }));
          running.delete(next.id);
          yield* Effect.log(`job ${view.kind} on "${view.title}" ${done.ok ? "done" : "failed"}`);
          yield* pump;
        }),
        scope,
      );
      running.set(next.id, fiber);
      // another may fit under the limit
      yield* pump;
    });

    /** Queue research on a ticket, on the person's word: runs when there is
     *  room under their limit. Says what happened, or why not. */
    const research = (asked: ResearchAsk) =>
      Effect.gen(function* () {
        const state = yield* store.get;
        // an investigation is answered with the harness and model the person
        // chose for those, and under its own steering — that room's
        const kind = researchKind(asked.ticket);
        const chosen = jobHarness(state, kind);
        const harness = chosen ? harnessFor(harnesses, chosen) : undefined;
        if (!harness) return `failed: collagen runs this job with ${chosen ? `"${chosen}", which it cannot run` : "the AI your user uses most, and none has worked with collagen yet"} — choose one for it on the settings page's AI tab, or with set-jobs`;
        const gate = allow(state, steeredBy(kind), asked.cause ?? "mine", true, asked.roomId);
        if ("held" in gate && gate.held === "unset") return `failed: ${gate.why}`;
        const model = modelFor(state, kind, harness.defaultModels);
        const title = asked.ticket.title ?? asked.ticket.goal;
        const queuedAt = yield* Clock.currentTimeMillis;
        const person = yield* SubscriptionRef.get(nameRef);
        // an investigation: a run per group of the goals asked for, in goal
        // order; one by one, each after the one before — after any of this
        // ticket's runs still to finish, too
        const run: InvestigationRun = asked.investigation ?? { brief: { question: title } };
        const runs = kind === "investigation" ? runsOf(goalsOf(run.brief).filter((goal) => asked.goals === undefined || asked.goals.includes(goal.id))) : [[]];
        if (runs.length === 0) return `failed: "${title}" has no goal ${asked.goals?.join(", ")} — its goals are on review-context`;
        const pace = paceOf(run.brief, state);
        const pending = [...(yield* Ref.get(waiting)).filter((job) => job.ticketId === asked.ticket.id).map((job) => job.id), ...(yield* SubscriptionRef.get(views)).filter((view) => view.ticketId === asked.ticket.id && view.state === "running").map((view) => view.id)];
        const jobs: Array<QueuedJob> = [];
        for (const goals of runs) {
          const before = pace === "one-by-one" ? (jobs.at(-1)?.id ?? pending.at(-1)) : undefined;
          jobs.push({
            id: crypto.randomUUID(),
            kind,
            ticketId: asked.ticket.id,
            title,
            harness: harness.id,
            ...(model ? { model } : {}),
            queuedAt,
            prompt: kind === "investigation" ? investigationPrompt({ id: asked.ticket.id, title }, goals.map((goal) => goal.id), asked.ask, person, name) : researchPrompt(asked.ticket, asked.ask, person, name),
            cwd: asked.cwd,
            ...(asked.cause === "others" ? { cause: "others" as const } : {}),
            ...(kind === "investigation" ? { goals: goals.map((goal) => goal.id) } : {}),
            ...(asked.ask?.trim() ? { ask: asked.ask.trim() } : {}),
            ...(before ? { after: before } : {}),
            roomId: asked.roomId,
          });
        }
        const queued = jobs.map((job): JobView => ({ id: job.id, kind, ticketId: job.ticketId, title: job.goals && runs.length > 1 ? `${title} · ${job.goals.join(", ")}` : title, harness: harness.id, ...(model ? { model } : {}), state: "queued", queuedAt, roomId: asked.roomId }));
        yield* store.update((now) => ({ ...now, queuedJobs: [...(now.queuedJobs ?? []), ...jobs] }));
        yield* SubscriptionRef.update(views, (all) => [...all, ...queued]);
        yield* Ref.update(waiting, (queue) => [...queue, ...jobs]);
        yield* pump;
        const shown = yield* SubscriptionRef.get(views);
        const started = jobs.filter((job) => shown.find((view) => view.id === job.id)?.state === "running").length;
        const limit = `collagen runs ${jobLimitOf(state)} job${jobLimitOf(state) === 1 ? "" : "s"} at a time`;
        if (jobs.length > 1)
          return `${jobs.length} runs queued on "${title}", one per group of goals, ${pace === "one-by-one" ? "one by one: each starts when the one before is done and reads what it found" : `all at once, as far as the limit allows (${limit})`}; ${started} running now. ${harness.name}${model ? ` (${model})` : ""} posts what each finds as your user's verdict, goal by goal. They show in the jobs list.`;
        if (started > 0)
          return `${kind === "investigation" ? "investigation run" : "research"} started on "${title}": ${harness.name}${model ? ` (${model})` : ""} reads it, looks into it, and posts what it found and what it needs from your user as a verdict on the ticket. It shows in the jobs list while it runs.`;
        const ahead = (yield* Ref.get(waiting)).findIndex((job) => job.id === jobs[0]!.id);
        return `${kind === "investigation" ? "investigation run" : "research"} on "${title}" is queued${ahead >= 0 ? `, ${ahead + 1} in line` : ""}${jobs[0]!.after ? ", after this ticket's run before it" : ""}: ${limit}.`;
      });

    /** Queue filing the review someone asked of the person's work, as their
     *  steering for review asks allowed: runs when there is room under their
     *  limit. Says what happened, or why not. */
    const file = (asked: FilingAsk, kind: "filing" | "answering" | "guidance" | "selfReview" = "filing") =>
      Effect.gen(function* () {
        const state = yield* store.get;
        const chosen = kind === "selfReview" ? reviewerHarness(state, asked.writer) : jobHarness(state, kind);
        const harness = chosen ? harnessFor(harnesses, chosen) : undefined;
        if (!harness) return `failed: collagen runs this job with ${chosen ? `"${chosen}", which it cannot run` : "the AI your user uses most, and none has worked with collagen yet"} — choose one for it on the settings page's AI tab, or with set-jobs`;
        const model = modelFor(state, kind, harness.defaultModels);
        const queuedAt = yield* Clock.currentTimeMillis;
        const job: QueuedJob = { id: crypto.randomUUID(), kind, ticketId: asked.requestId, title: asked.title, harness: harness.id, ...(model ? { model } : {}), queuedAt, prompt: asked.prompt, cwd: asked.cwd, cause: kind === "guidance" || kind === "selfReview" ? "mine" : (asked.cause ?? "others"), roomId: asked.roomId, reads: asked.reads, ...(asked.onTicket ? { onTicket: asked.onTicket } : {}) };
        yield* store.update((now) => ({ ...now, queuedJobs: [...(now.queuedJobs ?? []), job] }));
        const view: JobView = { id: job.id, kind, ticketId: job.ticketId, title: job.title, harness: harness.id, ...(model ? { model } : {}), state: "queued", queuedAt, roomId: job.roomId, ...(job.onTicket ? { onTicket: job.onTicket } : {}) };
        yield* SubscriptionRef.update(views, (all) => [...all, view]);
        yield* Ref.update(waiting, (queue) => [...queue, job]);
        yield* pump;
        const started = (yield* SubscriptionRef.get(views)).find((view) => view.id === job.id)?.state === "running";
        if (kind === "selfReview")
          return `self-review ${started ? "started" : "queued, after the jobs before it"}: ${harness.name}${model ? ` (${model})` : ""} reads the review and posts its comments and a verdict on it, marked as its own. It shows in the jobs list (job ${job.id}).`;
        return `${harness.name}${model ? ` (${model})` : ""} ${started ? "is reading" : "will read, once a job before it is done,"} the conversation the work was done in, and ${kind === "filing" ? "files the review ticket" : "answers the question"} in your user's name. It shows in the jobs list.`;
      });

    // the queue a restart left goes on, once collagen is up
    if (kept.length > 0) yield* Effect.forkIn(pump, scope);
    /** A running job says how far it is (job-progress). Says what happened. */
    const progress = (jobId: string, step: number, of: number | undefined, doing: string) =>
      Effect.gen(function* () {
        const view = (yield* SubscriptionRef.get(views)).find((candidate) => candidate.id === jobId);
        if (!view) return `failed: no job ${jobId}`;
        if (view.state !== "running") return `failed: that job is ${view.state}, not running`;
        if (!Number.isInteger(step) || step < 0 || (of !== undefined && (!Number.isInteger(of) || of < 1 || step > of))) return "failed: step is a whole number from 0, and of (when given) the steps in all, at least the step";
        const said = doing.trim().slice(0, 160);
        if (!said) return "failed: say what you are doing, in a few words";
        const at = yield* Clock.currentTimeMillis;
        yield* update(jobId, (running) => ({ ...running, progress: { step, ...(of !== undefined ? { of } : running.progress?.of !== undefined ? { of: running.progress.of } : {}), doing: said, at } }));
        return "noted: the people waiting on it see it.";
      });

    /** Stop a job: one waiting leaves the line, one running is ended. Says what happened. */
    const stop = (jobId: string) =>
      Effect.gen(function* () {
        const view = (yield* SubscriptionRef.get(views)).find((candidate) => candidate.id === jobId);
        if (!view) return `failed: no job ${jobId} — the jobs list has them`;
        if (view.state !== "queued" && view.state !== "running") return `failed: that job is ${view.state} already`;
        const fiber = running.get(jobId);
        running.delete(jobId);
        yield* Ref.update(waiting, (queue) => queue.filter((job) => job.id !== jobId));
        yield* letGo(jobId);
        yield* update(jobId, ({ progress: _progress, ...ended }) => ({ ...ended, state: "stopped", endedAt: Date.now() }));
        if (fiber) yield* Fiber.interrupt(fiber);
        yield* Effect.log(`job ${view.kind} on "${view.title}" stopped`);
        yield* Effect.forkIn(pump, scope);
        return `stopped: ${JOB_LABEL[view.kind]} on "${view.title}"`;
      });

    return { views, research, file, progress, stop } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
