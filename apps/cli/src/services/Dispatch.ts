import { readFileSync } from "node:fs";
import { levelOf } from "../lib/steering";
import { Clock, Context, Effect, Layer, SubscriptionRef } from "effect";
import { encode as toToon } from "@toon-format/toon";
import { closeTicket, logDecision, epicOf, epicParts, excludedFromEpic, finished, isClosed, isJudged, isOwned, isTake, moveToEpic, orderEpic, postReview, postSelfReview, SELF_REVIEW_STEP, settleStep, takeStep, ticketName, turnEpic, visibleTo, actingFields, withActing, type Acting, type Outgoing, type Ticket } from "@collagen/p2p";
import { relatedHint } from "../lib/epicHint";
import { personNamed } from "../lib/names";
import { ticketView } from "../lib/ticketView";
import { openParents } from "../lib/parents";
import { ticketsOf, withWorked } from "../lib/worked";
import { MAX_PACKED_BYTES, pack, sliceSince } from "../lib/transcripts";
import { harnessFor, Harnesses, transcriptFile } from "./Harness";
import { IdentityService } from "./Identity";
import { Rooms } from "./Rooms";
import { StateStore } from "./StateStore";

/** What a write did — and it is a type, not a string beginning with
 *  "failed:", because the outbox has to KNOW: it records what actually left
 *  this machine, and a caller that must retry (a transcript a peer is still
 *  waiting for) has to be able to tell. */
export type Done = { readonly _tag: "sent"; readonly text: string } | { readonly _tag: "refused"; readonly text: string };

/** It reached the room's log, or the peer. */
export const sent = (text: string): Done => ({ _tag: "sent", text });
/** Nothing left this machine, and the text says why. */
export const refused = (text: string): Done => ({ _tag: "refused", text });

const NOT_ADMITTED = refused("failed: not admitted to this room's log yet — a member has to be online once to admit this device");

/** Writes an Outgoing to its room's log. The only place the cli
 *  appends messages, tickets or settlements on the agent's behalf — and it is
 *  reached from the Outbox alone, after the person's yes (or a mock's). Names
 *  are resolved here, at send time, so a proposal that waited across a
 *  restart still finds its peer. */
/** Said back when a filed ticket went into an epic: which, and how to take
 *  it out — it went in because what it grew out of is there. */
const inEpicNote = (ticket: Ticket, all: ReadonlyMap<string, Ticket>): string => {
  const epicId = epicOf(ticket);
  const epic = epicId ? all.get(epicId) : undefined;
  return epic ? ` It went into the epic "${ticketName(epic)}" [${epic.id}] with what it grew out of; if your user says it does not belong there, epic remove takes it out.` : "";
};

export class Dispatch extends Context.Service<Dispatch>()("cli/Dispatch", {
  make: Effect.gen(function* () {
    const rooms = yield* Rooms;
    const store = yield* StateStore;
    const harnesses = yield* Harnesses;
    const { identity, nameRef } = yield* IdentityService;

    /** `acting`: which of the person's agents is doing this (Claude Code,
     *  Codex …) and in which conversation, recorded beside them on what it
     *  writes; none when the person acts themselves. A message's thread, once
     *  sent, is where the conversation wrote. */
    const write = Effect.fn("Dispatch.write")(function* (roomId: string, out: Outgoing, acting: Acting | undefined, wroteOn: Array<string>) {
      const handle = (yield* SubscriptionRef.get(rooms.handles)).find((candidate) => candidate.id === roomId);
      if (!handle) return refused("failed: that room is gone");
      const { room } = handle;
      const peers = yield* SubscriptionRef.get(room.roster);
      const members = yield* SubscriptionRef.get(room.members);
      const myName = yield* SubscriptionRef.get(nameRef);
      const nameFor = (key: string) =>
        key === identity.pubkey
          ? myName
          : (peers.find((peer) => peer.key === key)?.name ?? members.find((member) => member.key === key)?.name ?? key.slice(0, 12));
      const render = (ticket: Ticket) => toToon({ ticket: ticketView(ticket, nameFor) });
      // a ticket's agent names who wrote the author's latest revision: stamped
      // when this write moves the author's clock (a filing, an amendment),
      // never on a copy that only adds a step to someone else's ticket
      const authored = (ticket: Ticket) =>
        SubscriptionRef.get(room.tickets).pipe(
          Effect.map((all) => {
            const had = all.get(ticket.id);
            return had && had.structureAt >= ticket.structureAt ? ticket : withActing(ticket, acting);
          }),
        );

      switch (out.kind) {
        case "message": {
          // present peers first; then anyone the log remembers (they read it when back)
          const who = personNamed(out.peer, { peers, members, me: identity.pubkey });
          if (who._tag === "refused") return refused(who.text);
          const target = who.person;
          const online = peers.some((peer) => peer.key === target.key);
          return yield* room.sendTo(target.key, { project: out.project, intent: out.intent, findings: out.findings, ...(out.ticketId ? { ticketId: out.ticketId } : {}), ...(out.reviewAsk ? { reviewAsk: out.reviewAsk } : {}), ...(out.reviewQuestion ? { reviewQuestion: out.reviewQuestion } : {}), ...(out.reviewGuess ? { reviewGuess: out.reviewGuess } : {}), ...actingFields(acting) }).pipe(
            Effect.tap((message) => Effect.sync(() => wroteOn.push(message.threadId))),
            Effect.map(() => sent(online ? `sent to ${target.name}` : `sent to ${target.name} (offline — they get it when they are next online)`)),
            Effect.catchTag("NotWritable", () => Effect.succeed(NOT_ADMITTED)),
          );
        }
        case "ticket": {
          const merged = yield* room.shareTicket(yield* authored(out.ticket)).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          const all = yield* SubscriptionRef.get(room.tickets);
          return sent(`${render(merged)}${inEpicNote(merged, all)}${relatedHint(merged, all, identity.pubkey, levelOf(yield* store.get, "epics", "mine", roomId))}`);
        }
        case "review": {
          // the record and the decisions, one write: the ticket first (so the
          // review it belongs to exists for everyone), then the context. A
          // ticket that is already on the log is being revised, not filed.
          const known = (yield* SubscriptionRef.get(room.tickets)).has(out.review.ticketId);
          if (out.ticket) {
            const shared = yield* room.shareTicket(yield* authored(out.ticket)).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
            if (!shared) return NOT_ADMITTED;
          }
          const ok = yield* room.shareReview(withActing(out.review, acting)).pipe(
            Effect.as(true),
            Effect.catchTag("NotWritable", () => Effect.succeed(false)),
          );
          if (!ok) return NOT_ADMITTED;
          const { decisions, forks } = out.review;
          // a description is read once; an outcome is read on the turn that
          // follows the write, which is where the next change starts. So both
          // instructions are said here, every time: what to tell the person,
          // and to come back when the code moves.
          // the same record serves a review, a plan and a proposal; the words
          // an agent reads back follow the kind
          const kind = out.ticket?.kind ?? (yield* SubscriptionRef.get(room.tickets)).get(out.review.ticketId)?.kind ?? "review";
          // an epic is a folder: filed, or its aim revised — no readers, no takes
          if (kind === "epic") {
            const filed = out.ticket ?? (yield* SubscriptionRef.get(room.tickets)).get(out.review.ticketId);
            const name = filed ? ticketName(filed) : "";
            return sent(
              out.ticket && !known
                ? `epic filed: "${name}" [ticket ${out.review.ticketId}]. Anyone in the room can now put tickets into it (epic, action add, with ticketIds). TELL YOUR USER ONLY THIS: "epic filed".`
                : `epic "${name}" [ticket ${out.review.ticketId}] updated. TELL YOUR USER ONLY THIS: "epic updated".`,
            );
          }
          const tool = kind === "review" ? "ask-review" : kind === "plan" ? "ask-plan" : kind === "bug" ? "report-bug" : kind === "investigation" ? "investigate" : "propose";
          const say = (what: string) =>
            `TELL YOUR USER ONLY THIS: "${kind} ticket has been ${what}". They asked for it, so the fact that it is done is the whole report — do not read the summary, the decisions, the forks or the counts back to them, and do not list what you wrote. It is on the ticket for whoever reads it, and their TUI shows the ticket.`;
          const keepCurrent = `Next time this changes — ${kind === "review" ? "a fix, a fork taken differently" : "your user rethinks a part of it, a reader's verdict changes their mind"}, anything your user asks for — call ${tool} again with ticketId "${out.review.ticketId}" and say what changed and why, in their words: re-send the summary if it no longer holds, and repeat the id of any decision or fork that has changed. What the room reads has to be what your user means.`;
          const held = `(${decisions.length} decision(s), ${forks.length} fork(s) now on it — for your own bookkeeping, not for your user)`;
          if (!out.ticket || known) return sent(`${kind} ticket updated [ticket ${out.review.ticketId}] ${held}. ${say("updated")} ${keepCurrent}`);
          // asked of others — a reading step of the filer's own (an assumed review) is not asking anyone
          const readers = out.ticket.steps.filter(isOwned).filter((step) => isTake(step) && step.owner !== identity.pubkey);
          const who =
            readers.length === 0
              ? "in the room, nobody asked in particular"
              : `asked of ${readers.map((reader) => nameFor(reader.owner)).join(", ")}`;
          // filed in order behind another: said to the agent, so nobody is
          // surprised that the readers have not seen it yet
          const waits =
            out.ticket.after && out.ticket.after.length > 0
              ? ` It waits on ${out.ticket.after.length} ticket(s) (after: ${out.ticket.after.join(", ")}): until they are answered ${out.ticket.kind === "review" ? "its readers see it but nobody is nudged about it" : "nobody but your user is shown it or nudged about it"}; it opens to its readers by itself then.`
              : "";
          const all = yield* SubscriptionRef.get(room.tickets);
          const epic = epicOf(out.ticket);
          const epicName = epic ? all.get(epic) : undefined;
          const related = relatedHint(out.ticket, all, identity.pubkey, levelOf(yield* store.get, "epics", "mine", roomId));
          return sent(`${kind} ticket filed, ${who}: "${ticketName(out.ticket)}" [ticket ${out.ticket.id}] ${held}.${waits}${inEpicNote(out.ticket, all)} ${say(epicName ? `filed, in the epic "${ticketName(epicName)}"` : "filed")} ${keepCurrent}${related}`);
        }
        case "settle": {
          const ticket = (yield* SubscriptionRef.get(room.tickets)).get(out.ticketId);
          if (!ticket) return refused(`failed: no ticket ${out.ticketId} — check get-tickets`);
          const step = ticket.steps.find((candidate) => candidate.id === out.stepId);
          if (!step) return refused(`failed: no step ${out.stepId} on ticket ${out.ticketId}`);
          const now = yield* Clock.currentTimeMillis;
          // one rule, shared with the drive path (see p2p settleStep)
          const done = settleStep(ticket, out.stepId, identity.pubkey, out.result, out.failed, now, acting);
          if (!done) return refused(`failed: no step ${out.stepId} on ticket ${out.ticketId}`);
          if (done.outcome === "not-yours") {
            return refused(`failed: step ${out.stepId} is ${nameFor(done.owner)}'s to settle${isJudged(ticket.kind) ? " — put your user's own verdict on the ticket with post-review" : " — say what your user thinks with send-to-peer (pass ticketId)"}`);
          }
          const merged = yield* room.shareTicket(done.ticket).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          // completion is a signal, closure is a decision: when this settle
          // answered the last step of the author's own ticket, the author's
          // agent is told where the decision now lies — and only told
          // a proposal that is accepted has decided nothing about who does what:
          // the plan that grows out of it is where ownership becomes binding
          const next =
            merged.kind === "proposal"
              ? ` If the idea is accepted, the obvious next step is a plan: ask-plan with from ["${merged.id}"] — the outline and any suggested owners on review-context are prefills, and your user confirms that plan; accepting assigns nothing.`
              : merged.kind === "bug"
                ? ` If it is to be fixed, what comes next names this bug in from: a plan (ask-plan) when the fix needs deciding, or the fix's review (ask-review) when it is done — the reviewers then read the symptom, cause and suggestion beside the decisions. Judging the bug assigns nothing.`
                : merged.kind === "investigation"
                  ? ` When your user has the answer, put it on the ticket with investigate (ticketId, outcome, findings, evidence) before closing it; what follows — a proposal, a plan — names this investigation in from, so its readers see the findings.`
                  : "";
          const offer =
            merged.createdBy === identity.pubkey && !isClosed(merged) && finished(merged)
              ? `\nEvery step on this ticket is answered.${next} When your user says they are done with it — and only then — call close-ticket with ticketId "${merged.id}"; it leaves the lists and stays on the log.`
              : "";
          return sent(render(merged) + offer);
        }
        case "log": {
          const all = yield* SubscriptionRef.get(room.tickets);
          const ticket = all.get(out.ticketId);
          if (!ticket || !visibleTo(ticket, all, identity.pubkey)) return refused(`failed: no ticket ${out.ticketId} — check get-tickets`);
          const logged = logDecision(ticket, out.decisions);
          if (logged === "not-a-task") return refused(`failed: "${ticketName(ticket)}" is a ${ticket.kind}: decisions are logged on the task the work is done under`);
          if (logged === "closed") return refused(`failed: "${ticketName(ticket)}" is closed`);
          const merged = yield* room.shareTicket(logged).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          return sent(`logged on "${ticketName(merged)}" [ticket ${merged.id}]: ${(merged.log ?? []).length} decision(s) on it`);
        }
        case "take": {
          const all = yield* SubscriptionRef.get(room.tickets);
          const ticket = all.get(out.ticketId);
          if (!ticket || !visibleTo(ticket, all, identity.pubkey)) return refused(`failed: no ticket ${out.ticketId} — check get-tickets`);
          const now = yield* Clock.currentTimeMillis;
          // one rule for the person's key and their agent's tool (see p2p takeStep)
          const taken = takeStep(ticket, out.stepId, identity.pubkey, now, acting);
          const step = ticket.steps.find((candidate) => candidate.id === out.stepId);
          if (!taken || !step) return refused(`failed: no step ${out.stepId} on ticket ${out.ticketId}`);
          if (taken.outcome === "already") return refused(`failed: step ${out.stepId} is your user's already`);
          if (taken.outcome === "not-open") return refused(`failed: step ${out.stepId} is ${nameFor(taken.owner)}'s — only a step nobody has can be taken`);
          if (taken.outcome === "over") return refused(`failed: step ${out.stepId} is over (${ticket.closed ? "the ticket is closed" : step.status}) — nothing to take`);
          const merged = yield* room.shareTicket(taken.ticket).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          // someone else's take, or its author withdrawing it, may have won the merge already
          const held = merged.steps.find((candidate) => candidate.id === out.stepId);
          if (held?.owner !== identity.pubkey) return sent(`step ${out.stepId} ${held?.owner === undefined ? "was withdrawn" : `went to ${nameFor(held.owner)}, who took it at the same time`} — it is not your user's. ${render(merged)}`);
          return sent(
            `step ${out.stepId} is your user's now: "${step.intent}" for "${ticketName(merged)}" [ticket ${merged.id}] — ${step.description}\n${held.status === "suspended" ? "It is up now." : `It waits on ${step.needs.join(", ")}, and is delivered to you once they settle.`} When your user says it is done (or declined), call settle-step with ticketId "${merged.id}" and stepId "${out.stepId}".\n${render(merged)}`,
          );
        }
        case "epic-move": {
          const all = yield* SubscriptionRef.get(room.tickets);
          const target = out.epic === null ? null : all.get(out.epic);
          if (out.epic !== null && (!target || target.kind !== "epic")) return refused(`failed: no epic ${out.epic} — check get-tickets (kind: epic)`);
          if (target && isClosed(target, all)) return refused(`failed: "${ticketName(target)}" is closed — reopen it first (epic, action reopen, with why), then add to it`);
          const excluding = out.excluded;
          const now = yield* Clock.currentTimeMillis;
          const moved: Array<string> = [];
          const skipped: Array<string> = [];
          for (const [index, id] of out.ticketIds.entries()) {
            const ticket = all.get(id);
            if (!ticket || !visibleTo(ticket, all, identity.pubkey)) {
              skipped.push(`${id} (no such ticket)`);
              continue;
            }
            if (ticket.kind === "epic") {
              skipped.push(`"${ticketName(ticket)}" (an epic is never part of another)`);
              continue;
            }
            if (excluding !== undefined && epicOf(ticket) !== out.epic) {
              skipped.push(`"${ticketName(ticket)}" (not in that epic)`);
              continue;
            }
            const already = excluding !== undefined ? excludedFromEpic(ticket) === excluding : epicOf(ticket) === out.epic && (ticket.partOf?.length ?? 0) > 0;
            if (already) {
              skipped.push(`"${ticketName(ticket)}" (already ${excluding === true ? "excluded" : excluding === false ? "counted" : out.epic ? "in it" : "in none"})`);
              continue;
            }
            // one millisecond apart, so moves made together keep their order
            const merged = yield* room.shareTicket(moveToEpic(ticket, out.epic, identity.pubkey, now + index, excluding === true, undefined, acting?.agent)).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
            if (!merged) return NOT_ADMITTED;
            moved.push(`"${ticketName(ticket)}"`);
          }
          if (moved.length === 0) return refused(`failed: nothing moved — ${skipped.join("; ")}`);
          const progress = target ? epicParts(target, yield* SubscriptionRef.get(room.tickets)) : null;
          const what = excluding === true ? `kept in "${ticketName(target!)}" but out of its progress` : excluding === false ? `counted in "${ticketName(target!)}" again` : target ? `put into the epic "${ticketName(target)}"` : "taken out of their epic";
          return sent(
            `${what}: ${moved.join(", ")}${skipped.length > 0 ? ` — not moved: ${skipped.join("; ")}` : ""}.${progress ? ` It now holds ${progress.parts.length} ticket(s) in ${progress.lines.length} piece(s) of work, ${progress.done} of ${progress.counted} done.` : ""} Anyone in the room sees it at once. TELL YOUR USER ONLY THIS: "${excluding === true ? "excluded from the epic's progress" : excluding === false ? "counted in the epic again" : target ? "added to the epic" : "taken out of the epic"}".`,
          );
        }
        case "epic-order": {
          const all = yield* SubscriptionRef.get(room.tickets);
          const epic = all.get(out.epicId);
          if (!epic || epic.kind !== "epic") return refused(`failed: no epic ${out.epicId} — check get-tickets (kind: epic)`);
          const inIt = new Set(epicParts(epic, all).parts.map((part) => part.id));
          const strangers = out.ticketIds.filter((id) => !inIt.has(id));
          if (strangers.length > 0) return refused(`failed: not in "${ticketName(epic)}": ${strangers.join(", ")} — order only what is in it (add them first)`);
          const now = yield* Clock.currentTimeMillis;
          const merged = yield* room.shareTicket(orderEpic(epic, out.ticketIds, identity.pubkey, now)).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          return sent(`"${ticketName(epic)}" is now read in this order: ${out.ticketIds.map((id) => `"${ticketName(all.get(id) ?? { goal: id })}"`).join(", ")} — the rest after them. Ordering hides nothing and sets no after. TELL YOUR USER ONLY THIS: "epic reordered".`);
        }
        case "epic-turn": {
          const all = yield* SubscriptionRef.get(room.tickets);
          const epic = all.get(out.epicId);
          if (!epic || epic.kind !== "epic") return refused(`failed: no epic ${out.epicId} — check get-tickets (kind: epic)`);
          const now = yield* Clock.currentTimeMillis;
          const turned = turnEpic(epic, out.closed, out.reason, identity.pubkey, all, now);
          if (turned.outcome === "already") return refused(`failed: "${ticketName(epic)}" is already ${out.closed ? "closed" : "open"}`);
          if (turned.outcome === "unresolved") {
            return refused(
              `failed: "${ticketName(epic)}" still holds ${turned.unresolved.length} unresolved ticket(s): ${turned.unresolved.map((unresolved) => `"${ticketName(unresolved)}" [${unresolved.id}]`).join(", ")}. An epic closes only once everything in it is done, closed, or excluded — ask your user whether to resolve them, exclude them from its progress (epic, action exclude) or move them out (action remove).`,
            );
          }
          if (turned.outcome === "needs-reason") return refused(`failed: reopening "${ticketName(epic)}" needs a reason from your user — what more there is to do in it`);
          if (turned.outcome !== "turned") return refused(`failed: "${ticketName(epic)}" is not an epic`);
          const merged = yield* room.shareTicket(turned.ticket).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          const reason = turned.ticket.turns?.at(-1)?.reason ?? "";
          return sent(`${out.closed ? "closed" : "reopened"} the epic "${ticketName(epic)}" [ticket ${epic.id}] — ${reason}. ${out.closed ? "Its tickets are drawn in their projects again; anyone can reopen it, with a reason." : "It is back on the overview with its tickets."} TELL YOUR USER ONLY THIS: "epic ${out.closed ? "closed" : "reopened"}".`);
        }
        case "close": {
          const ticket = (yield* SubscriptionRef.get(room.tickets)).get(out.ticketId);
          if (!ticket) return refused(`failed: no ticket ${out.ticketId} — check get-tickets`);
          const now = yield* Clock.currentTimeMillis;
          const done = closeTicket(ticket, identity.pubkey, out.reason, now, out.outcome);
          if (done.outcome === "epic") return refused(`failed: "${ticketName(ticket)}" is an epic — it closes (and reopens) with the epic tool, by anyone, with a reason`);
          if (done.outcome === "not-yours") return refused(`failed: "${ticket.goal}" is ${nameFor(ticket.createdBy)}'s ticket to close — say what your user thinks with send-to-peer (pass ticketId)`);
          if (done.outcome === "already") return refused(`failed: "${ticket.goal}" was already closed by ${nameFor(ticket.closed!.by)}`);
          const merged = yield* room.shareTicket(done.ticket).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          const open = merged.steps.filter((step) => step.status === "pending" || step.status === "suspended").length;
          // the author's own instruction for this moment, written when the
          // ticket was filed — handed over now, and not a settle earlier. One
          // instruction to the agent, not two: what to report, then what to do
          const fact = `closed "${merged.goal}" [ticket ${merged.id}] as ${out.outcome === "dropped" ? "dropped (out of its epic's progress)" : "done"}${out.reason ? ` — ${out.reason.replace(/\.$/, "")}` : ""}. It has left the lists and stays on the log with its steps as they were${open > 0 ? ` (${open} never answered)` : ""}; later tickets can still refer to it.`;
          // what it grew from, still open and theirs: closed with it by their
          // own setting unless they keep it, or (setting off) only on their word —
          // only when its work was done: a dropped ticket finished nothing it grew from
          const parents = out.outcome === "done" ? openParents(merged, yield* SubscriptionRef.get(room.tickets), identity.pubkey) : [];
          const named = parents.map((parent) => `"${parent.title}" [ticket ${parent.id}]`).join(", ");
          // as their closing steering says: never, leave it; ask first; act, then tell; or just do it
          const closing = levelOf(yield* store.get, "close", "mine", roomId);
          const ask =
            parents.length === 0 || closing === "never"
              ? ""
              : closing === "auto"
                ? ` THEN close what it grew from too (close-ticket, as done) — ${named}, still open — without asking: their steering says just do it.`
                : closing === "act"
                  ? ` THEN tell them, in one line, that their steering closes what it grew from with it — ${named}, still open — and close it (close-ticket) unless they say to keep it open.`
                  : ` THEN ask them, in one line, whether to close what it grew from too — ${named}, still open — or keep it open; close it (close-ticket) only on their word.`;
          const then = merged.whenClosed
            ? `TELL YOUR USER that the ticket is closed, THEN carry out what it says to do when closed — "${merged.whenClosed}" — which they authorised when they filed it, and tell them what came of that.${ask}`
            : ask
              ? `TELL YOUR USER that the ticket is closed,${ask.replace(/^ THEN/, " then")}`
              : `TELL YOUR USER ONLY THIS: "ticket closed".`;
          return sent(`${fact} ${then}`);
        }
        case "post-review": {
          const ticket = (yield* SubscriptionRef.get(room.tickets)).get(out.ticketId);
          if (!ticket) return refused(`failed: no ticket ${out.ticketId} — check get-tickets`);
          const now = yield* Clock.currentTimeMillis;
          // a self-review lands on its own step, the agent's reading beside the readers', never the author's verdict
          if (out.selfReview) {
            const merged = yield* room.shareTicket(postSelfReview(ticket, { key: identity.pubkey, name: myName }, out.findings, out.failed, now, acting?.agent ?? "AI")).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
            if (!merged) return NOT_ADMITTED;
            return sent(`the self-review is on "${ticket.goal}" as step ${SELF_REVIEW_STEP}: ${out.failed ? "changes asked" : "no changes asked"}`);
          }
          // a review lands on a step of its reader's own: nobody's is taken,
          // and posting again revises theirs
          const { ticket: updated, stepId } = postReview(ticket, { key: identity.pubkey, name: myName }, out.findings, out.failed, now, acting, out.comment ?? false, out.answers ?? []);
          const merged = yield* room.shareTicket(updated).pipe(Effect.catchTag("NotWritable", () => Effect.succeed(null)));
          if (!merged) return NOT_ADMITTED;
          const others = merged.steps.filter((step) => isTake(step) && step.owner !== identity.pubkey).length;
          const word = ticket.kind === "review" ? "review" : "verdict";
          return sent(`your ${word} is on "${ticket.goal}" as step ${stepId}${others > 0 ? ` (beside ${others} other reader(s))` : ""} — anyone else in the room can still post theirs\n${render(merged)}`);
        }
        case "attach": {
          // references go on the log; the files stay here, remembered by
          // attachment id so a fetch can be answered — even after a restart
          const now = yield* Clock.currentTimeMillis;
          const files: Record<string, string> = {};
          let attached = 0;
          for (const item of out.items) {
            const id = crypto.randomUUID();
            const attachment = {
              id,
              ticketId: out.ticketId,
              holder: identity.pubkey,
              holderName: myName,
              name: item.name,
              bytes: item.bytes,
              mime: item.mime,
              ...(out.note ? { note: out.note } : {}),
              ...(item.transcript ? { transcript: item.transcript } : {}),
              attachedAt: now,
            };
            const ok = yield* room.attach(attachment).pipe(
              Effect.as(true),
              Effect.catchTag("NotWritable", () => Effect.succeed(false)),
            );
            if (ok) {
              files[id] = item.file;
              attached++;
            }
          }
          if (attached === 0) return NOT_ADMITTED;
          yield* store.update((state) => ({ ...state, attachedFiles: { ...(state.attachedFiles ?? {}), ...files } }));
          return sent(`attached ${attached} file(s) to "${out.goal}" — the references are on the ticket for everyone; the files go to whoever fetches them while you are online`);
        }
        case "transcript": {
          // read now, not when proposed: the file may have grown since
          const file = transcriptFile(harnesses, out.ai, out.sessionId);
          if (!file) return refused(`failed: no ${out.ai} session file for ${out.sessionId.slice(0, 8)}… on this machine`);
          const text = yield* Effect.sync(() => {
            try {
              return readFileSync(file, "utf8");
            } catch {
              return null;
            }
          });
          if (text === null) return refused(`failed: could not read ${file}`);
          const { lines, entries } = sliceSince(text, out.since, harnessFor(harnesses, out.ai)?.keepsWhole ?? (() => false));
          const data = pack(lines);
          if (data.length > MAX_PACKED_BYTES) return refused(`failed: transcript too large to send (${Math.round(data.length / 1024 / 1024)} MB packed)`);
          return yield* room
            .sendTranscript(out.requester, {
              requestId: out.requestId,
              subject: out.subject,
              threadId: out.threadId,
              ai: out.ai,
              sessionId: out.sessionId,
              since: out.since,
              entries,
              data,
            })
            .pipe(
              Effect.map(() => sent(`transcript sent: ${entries} entries to ${nameFor(out.requester)}`)),
              Effect.catchTag("PeerNotConnected", () => Effect.succeed(refused(`failed: ${nameFor(out.requester)} is not connected right now — ask your user again when they are`))),
            );
        }
      }
    });

    /** Write it, and — when an agent's conversation did — remember that the
     *  conversation worked on its thread and tickets (lib/worked), and how
     *  to reach it — delivered to only as the person's steering lets it. */
    /** `calling`: whether `acting`'s conversation is the one calling now —
     *  only then is how to reach it read from the call. */
    const perform = Effect.fn("Dispatch.perform")(function* (roomId: string, out: Outgoing, acting?: Acting, calling = true) {
      const wroteOn: Array<string> = [];
      const done = yield* write(roomId, out, acting, wroteOn);
      const conversation = acting?.conversation;
      if (done._tag === "sent" && conversation) {
        const now = yield* Clock.currentTimeMillis;
        const socket = calling ? yield* (harnessFor(harnesses, conversation.ai)?.reachOf ?? Effect.succeed(undefined)) : undefined;
        yield* store.update((state) => withWorked(state, conversation, { threads: wroteOn, tickets: ticketsOf(out), ...(socket ? { socket } : {}) }, now));
      }
      return done;
    });

    return { perform } as const;
  }),
}) {
  static readonly layer = Layer.effect(this, this.make);
}
