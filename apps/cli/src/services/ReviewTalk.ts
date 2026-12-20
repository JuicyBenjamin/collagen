import { randomUUID } from "node:crypto";
import { Effect, Semaphore, SubscriptionRef } from "effect";
import { actingFields, type DraftComment, type ReviewComment } from "@collagen/p2p";
import type { DraftsResult, DraftView, HostWrite, LineComment, Outdated, SubmitResult, TalkView, Verdict } from "@collagen/review-web/data";
import { forPeople } from "@collagen/review-web/forPeople";
import { sameComment } from "@collagen/review-web/sameComment";
import { asksForChanges, readStrength, withStrength, type Strength } from "@collagen/review-web/strength";
import { acting as actingNow } from "../lib/agents";
import type { Harnesses } from "./Harness";
import { allow, withHost, type Permit } from "../lib/steering";
import { placeComment, whereOf, type Spot } from "../lib/comments";
import { IdentityService } from "./Identity";
import { hostOf, type RepoHost } from "./RepoHost";
import { followComments, type Followed } from "./ReviewFollow";
import { hostLink, reviewHunks, reviewNamed } from "./ReviewView";
import { StateStore } from "./StateStore";

// Comments on a review's code — on lines, or on a whole file — as GitHub
// has them: a review is written, then finished. The reader's AI DRAFTS comments while it reviews; accepted (as
// they are, or edited), a draft joins the reader's review in progress —
// PENDING, with the comments they write on the page themselves. Drafts and
// pending comments are this machine's only. FINISHING the review says them
// all at once: on the room's log as the reader's (ReviewComments — the
// author's agent reads them in review-context) and, when the review has an
// open pull request, on it as one review with the reader's verdict, through
// their own gh — wired here, so neither the page nor the AI calls GitHub. A
// single comment can still be said at once, as GitHub's "Add single comment".

/** A comment as the agent drafts it: where it sits — lines of the branch's
 *  code as the diff shows them, or a whole file — and its words. */
export interface DraftInput {
  readonly spot: Spot;
  /** what a person reads, beside the code and on the host */
  readonly body: string;
  /** the AI's longer version, for an agent — a person opens it on purpose */
  readonly detail?: string;
  /** how strongly it asks for a change — a prefix on its words */
  readonly strength?: Strength;
  /** a fork: the decision or fork it branches off, by id */
  readonly forkOf?: string;
}

type Found = NonNullable<Effect.Success<ReturnType<typeof reviewNamed>>>;

/** Where a comment record sits, and nothing else of it. */
const spotOf = (comment: Spot): Spot =>
  comment.subject === "file"
    ? { subject: "file", file: comment.file }
    : { file: comment.file, line: comment.line, side: comment.side, ...(comment.startLine !== undefined ? { startLine: comment.startLine, startSide: comment.startSide ?? comment.side } : {}) };

/** A record where it stands now (ReviewFollow): its spot and commit those
 *  followed to, outdated when its code changed; as it was when nothing moved. */
const placedAt = <T extends Spot & { readonly commit: string }>(record: T, followed: Followed | undefined): T & { readonly outdated?: Outdated } => {
  if (!followed) return record;
  const { subject: _subject, line: _line, side: _side, startLine: _startLine, startSide: _startSide, ...rest } = record as T & { subject?: unknown; line?: unknown; side?: unknown; startLine?: unknown; startSide?: unknown };
  return { ...rest, ...followed.spot, commit: followed.commit, ...(followed.outdated ? { outdated: followed.outdated } : {}) } as unknown as T & { readonly outdated?: Outdated };
};
/** What following a record needs of it. */
const toFollow = (record: Spot & { readonly id: string; readonly commit: string }) => ({ id: record.id, commit: record.commit, spot: spotOf(record) });

/** Why a fork cannot branch off what it names: the review has no decision or fork with that id. */
const forkRefused = (found: Found, forkOf: string | undefined): string | null =>
  forkOf === undefined || found.review.forks.some((fork) => fork.id === forkOf)
    ? null
    : found.review.decisions.some((decision) => decision.id === forkOf)
      ? `${forkOf} is a decision, not a fork: comment on it plainly`
      : `the review has no fork ${forkOf}`;

/** Words with nothing in them but, at most, a strength. */
const saysNothing = (body: string) => readStrength(body).text.trim().length === 0;

const isPending = (draft: DraftComment) => draft.status === "pending";
const isAi = (draft: DraftComment) => draft.status === "ai" || draft.status === undefined;
/** On the pull request already, not yet in the room: held as it is until a
 *  finish tells the room — never edited, moved or dropped. */
const isPosted = (draft: DraftComment) => draft.status === "posted";

/** A draft as a person reads it: one kept from before drafts had a detail,
 *  written for an AI, gets its short version, the long one beside it. One on
 *  the host already stays as it went there. */
const forPeopleFirst = (draft: DraftComment): DraftComment => (draft.detail !== undefined || isPosted(draft) ? draft : { ...draft, ...forPeople(draft.body) });

/** What is not said yet on a review, on this machine: the AI's drafts and the reader's pending comments. */
export const draftsOf = (ticketId: string) => StateStore.use((store) => store.get).pipe(Effect.map((state): ReadonlyArray<DraftComment> => (state.drafts?.[ticketId] ?? []).map(forPeopleFirst)));

/** The ids of the reader's latest finishes of a review from the page. */
const finishedOf = (ticketId: string) => StateStore.use((store) => store.get).pipe(Effect.map((state): ReadonlyArray<string> => state.finished?.[ticketId] ?? []));

/** Change a review's drafts — and, with `finished`, record that finish as
 *  done in the same write, so it is never half recorded. */
const setDrafts = (ticketId: string, change: (drafts: ReadonlyArray<DraftComment>) => ReadonlyArray<DraftComment>, finished: string | null = null) =>
  StateStore.use((store) =>
    store.update((state) => {
      const next = change((state.drafts?.[ticketId] ?? []).map(forPeopleFirst));
      const { [ticketId]: _gone, ...rest } = state.drafts ?? {};
      const before = state.finished?.[ticketId] ?? [];
      return {
        ...state,
        drafts: next.length > 0 ? { ...rest, [ticketId]: [...next] } : rest,
        ...(finished !== null ? { finished: { ...state.finished, [ticketId]: [...before.filter((id) => id !== finished), finished].slice(-20) } } : {}),
      };
    }),
  );

/** One write at a time per review: every change to its drafts and pending
 *  comments waits while a finish is under way — two tabs, or the page and
 *  the agent, can neither finish it twice nor delete what is being sent. */
const locks = new Map<string, Semaphore.Semaphore>();
const one = <A, E, R>(ticketId: string, effect: Effect.Effect<A, E, R>) => {
  let lock = locks.get(ticketId);
  if (!lock) {
    lock = Semaphore.makeUnsafe(1);
    locks.set(ticketId, lock);
  }
  return lock.withPermit(effect);
};



/** Draft comments on a review's code, each placed on the diff as the reader's
 *  clone has it now (the commit it was read at goes with it): what cannot sit
 *  on a line of the diff is refused, with why, and the rest kept. */
export const draftComments = (ticketId: string, items: ReadonlyArray<DraftInput>) => one(ticketId, draftOnce(ticketId, items));
const draftOnce = Effect.fn("ReviewTalk.draft")(function* (ticketId: string, items: ReadonlyArray<DraftInput>) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { error: `no review ticket ${ticketId} in any room here` };
  if (found.ticket.kind !== "review") return { error: `"${found.ticket.goal}" is a ${found.ticket.kind}: comments go on a review's code` };
  const diff = yield* reviewHunks(found);
  if ("error" in diff) return { error: `cannot read the review's code here: ${diff.error}` };
  const now = Date.now();
  const kept: Array<DraftComment> = [];
  const refused: Array<{ readonly at: string; readonly why: string }> = [];
  items.forEach((item, index) => {
    const spot = spotOf({ ...item.spot, file: item.spot.file.trim() });
    // a person reads the short version; written for an AI, the long one stays beside it
    const words = forPeople(item.body);
    const detail = item.detail?.trim() || words.detail;
    const body = withStrength(item.strength ?? null, words.body);
    const reason = saysNothing(body) ? "it says nothing" : (forkRefused(found, item.forkOf) ?? placeComment(diff.hunks, spot));
    if (reason) refused.push({ at: `#${index + 1} (${whereOf(spot)})`, why: reason });
    else kept.push({ id: randomUUID(), ticketId, ...spot, body, ...(detail ? { detail } : {}), ...(item.forkOf !== undefined ? { forkOf: item.forkOf } : {}), commit: diff.commit, status: "ai", ts: now + index });
  });
  if (kept.length > 0) yield* setDrafts(ticketId, (drafts) => [...drafts, ...kept]);
  return { drafted: kept, refused };
});

/** A self-review's comments, said at once on the room's log: the author's
 *  own AI's reading (`agent`), marked as such, never the author's word.
 *  Each is placed on the diff as the clone has it now; what cannot sit on
 *  it is refused, with why, and the rest are said, each named by its `job`. */
export const saySelfReview = (ticketId: string, items: ReadonlyArray<DraftInput>, agent: string, job: string) => one(ticketId, selfReviewOnce(ticketId, items, agent, job));
const selfReviewOnce = Effect.fn("ReviewTalk.selfReview")(function* (ticketId: string, items: ReadonlyArray<DraftInput>, agent: string, job: string) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { error: `no review ticket ${ticketId} in any room here` };
  const refuses = yield* roomRefuses(found);
  if (refuses) return { error: refuses };
  const diff = yield* reviewHunks(found);
  if ("error" in diff) return { error: `cannot read the review's code here: ${diff.error}` };
  const { identity, nameRef } = yield* IdentityService;
  const name = yield* SubscriptionRef.get(nameRef);
  const now = Date.now();
  const said: Array<ReviewComment> = [];
  const refused: Array<{ readonly at: string; readonly why: string }> = [];
  for (const [index, item] of items.entries()) {
    const spot = spotOf({ ...item.spot, file: item.spot.file.trim() });
    const words = forPeople(item.body);
    const detail = item.detail?.trim() || words.detail;
    const body = withStrength(item.strength ?? null, words.body);
    const reason = saysNothing(body) ? "it says nothing" : placeComment(diff.hunks, spot);
    if (reason) {
      refused.push({ at: `#${index + 1} (${whereOf(spot)})`, why: reason });
      continue;
    }
    // named by its job: a job run again after a restart finds what it said already
    const comment: ReviewComment = { id: `${job}:${index}`, ticketId, author: identity.pubkey, authorName: name, ...spot, commit: diff.commit, body, ...(detail ? { detail } : {}), agent, selfReview: true, ts: now + index };
    const logged = yield* found.room.comment(comment).pipe(
      Effect.as(true),
      Effect.catchTag("NotWritable", () => Effect.succeed(false)),
    );
    if (!logged) return { error: "the room's log refused it" };
    said.push(comment);
  }
  return { said, refused };
});

/** Accept AI drafts — the ones named, or all — into the reader's review: they
 *  are pending now, with their words as edited where an edit is given, and
 *  said when the review is finished. */
export const acceptDrafts = (ticketId: string, ids: ReadonlyArray<string> | null, edits: Readonly<Record<string, string>> = {}) => one(ticketId, acceptOnce(ticketId, ids, edits));
const acceptOnce = Effect.fn("ReviewTalk.accept")(function* (ticketId: string, ids: ReadonlyArray<string> | null, edits: Readonly<Record<string, string>>) {
  const waiting = (yield* draftsOf(ticketId)).filter(isAi);
  const chosen = ids === null ? waiting : waiting.filter((draft) => ids.includes(draft.id));
  const failed: Array<{ readonly id: string; readonly error: string }> = (ids ?? []).filter((id) => !waiting.some((draft) => draft.id === id)).map((id) => ({ id, error: "no such draft — accepted or declined already" }));
  const moved = new Map<string, string>();
  for (const draft of chosen) {
    const body = (edits[draft.id] ?? draft.body).trim();
    if (saysNothing(body)) failed.push({ id: draft.id, error: "it says nothing — decline it instead" });
    else moved.set(draft.id, body);
  }
  if (moved.size > 0) yield* setDrafts(ticketId, (drafts) => drafts.map((draft) => (moved.has(draft.id) ? { ...draft, body: moved.get(draft.id)!, status: "pending" as const, drafted: true } : draft)));
  return { done: moved.size, failed } satisfies DraftsResult;
});

/** A comment the reader wrote on the page, into their review: pending, said
 *  when they finish it — another option at a fork when it
 *  names one (`forkOf`). */
export const addToReview = (ticketId: string, spot: Spot, commit: string, body: string, forkOf: string | null = null) => one(ticketId, addOnce(ticketId, spot, commit, body, forkOf));
const addOnce = Effect.fn("ReviewTalk.addToReview")(function* (ticketId: string, spot: Spot, commit: string, body: string, forkOf: string | null) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { error: `no review ticket ${ticketId} in any room here` } satisfies HostWrite;
  const text = body.trim();
  if (saysNothing(text)) return { error: "Write the comment first." } satisfies HostWrite;
  const refused = forkRefused(found, forkOf ?? undefined);
  if (refused) return { error: refused } satisfies HostWrite;
  const draft: DraftComment = { id: randomUUID(), ticketId, ...spot, commit, body: text, ...(forkOf !== null ? { forkOf } : {}), status: "pending", ts: Date.now() };
  yield* setDrafts(ticketId, (drafts) => [...drafts, draft]);
  return { ok: true as const } satisfies HostWrite;
});

/** New words for a pending comment or a draft. */
export const editDraft = (ticketId: string, id: string, body: string) => one(ticketId, editOnce(ticketId, id, body));
const editOnce = Effect.fn("ReviewTalk.edit")(function* (ticketId: string, id: string, body: string) {
  const text = body.trim();
  if (saysNothing(text)) return { done: 0, failed: [{ id, error: "it says nothing — delete it instead" }] } satisfies DraftsResult;
  if (!(yield* draftsOf(ticketId)).some((draft) => draft.id === id && !isPosted(draft))) return { done: 0, failed: [{ id, error: "no such comment — said or deleted already" }] } satisfies DraftsResult;
  yield* setDrafts(ticketId, (drafts) => drafts.map((draft) => (draft.id === id ? { ...draft, body: text } : draft)));
  return { done: 1, failed: [] } satisfies DraftsResult;
});

/** Drop drafts or pending comments — the ones named; or, with none named,
 *  every one of a kind: the AI's drafts ("ai") or the review's ("pending"). */
export const dropDrafts = (ticketId: string, ids: ReadonlyArray<string> | null, kind: "ai" | "pending" = "ai") => one(ticketId, dropOnce(ticketId, ids, kind));
const dropOnce = Effect.fn("ReviewTalk.drop")(function* (ticketId: string, ids: ReadonlyArray<string> | null, kind: "ai" | "pending") {
  const before = (yield* draftsOf(ticketId)).length;
  yield* setDrafts(ticketId, (drafts) => drafts.filter((draft) => isPosted(draft) || (ids === null ? !(kind === "pending" ? isPending(draft) : isAi(draft)) : !ids.includes(draft.id))));
  return before - (yield* draftsOf(ticketId)).length;
});

/** Where a comment goes besides the room: an open pull request on its host,
 *  or nowhere — and why. */
type Target =
  | { readonly roomOnly: string }
  | { readonly refused: string }
  | { readonly host: RepoHost; readonly link: string; readonly number: number; readonly author: string; readonly permit: Permit<"host"> };

/** Who is finishing or saying it: the reader on the page, or their agent —
 *  with their answer to "also on the pull request?" once it has asked them. */
export type SaidFrom = { readonly page: true } | { readonly agent: true; readonly onHost?: boolean };

/** The open pull request comments also go to, if the review has one, its
 *  host takes comments, and it is someone else's — or why they are said in
 *  the room only. On the reader's own pull request (the one signed in to
 *  the host opened it) nothing goes to the host: there they would be the
 *  only one to read it, and collagen holds it already. */
const hostFor = (found: Found, shownAs: string | null, from: SaidFrom): Effect.Effect<Target, never, StateStore> =>
  Effect.gen(function* () {
    const link = hostLink(found.review, found.project);
    const host = link ? hostOf(link) : undefined;
    if (!link || !host) return { roomOnly: "the review names no pull request" };
    const named = yield* host.pull(link, found.review.branch);
    if ("none" in named) return { roomOnly: named.none };
    if (named.pull.state !== "open") return { roomOnly: `pull request #${named.pull.number} is ${named.pull.state}` };
    // a write goes out under whoever gh is signed in as now — asked again,
    // never remembered; if the page showed someone else, it says so first
    const viewer = yield* host.viewerNow;
    if (!("user" in viewer)) return { refused: viewer.signIn };
    if (shownAs !== null && viewer.user.login !== shownAs) return { refused: `${host.name} has ${viewer.user.login} signed in now, not ${shownAs} as the page showed — reload the page to see whose name this goes out under.` };
    if (viewer.user.login === named.pull.author) return { roomOnly: "a self-authored pull request: its only reader would be its author" };
    // the reader's own act on the host, in their name: as their steering says
    if ("agent" in from && from.onHost === false) return { roomOnly: "your user chose the room only" };
    const gate = allow(yield* (yield* StateStore).get, "host", "mine", "agent" in from && from.onHost === true, found.roomId);
    if ("held" in gate && gate.held === "unset") return { roomOnly: `collagen posts nothing on ${host.name} until a repo-host steering level is chosen` };
    if ("held" in gate && gate.held === "never") return { roomOnly: `repo-host steering is never, so collagen posts nothing on ${host.name}` };
    if ("held" in gate)
      return {
        refused:
          "page" in from
            ? `Not sent: repo-host steering is ask first — the agent posts it on ${host.name} when asked.`
            : `NOT FINISHED — ${gate.why}: ask your user whether this should also go on the pull request on ${host.name}, as them through their own gh. Then do it again with onHost: true, or onHost: false for the room only.`,
      };
    return { host, link, number: named.pull.number, author: named.pull.author, permit: gate.go };
  });

/** The room takes nothing from a member not admitted to its log yet — asked
 *  before anything reaches the host, so nothing is half-said. */
const roomRefuses = (found: Found) =>
  SubscriptionRef.get(found.room.writable).pipe(Effect.map((writable) => (writable ? null : "not admitted to the room's log yet — try again once a member is online")));

/** Put comments on the room's log as the reader's, each with where it is on
 *  the host when it went there too. */
const logComments = (
  found: Found,
  said: ReadonlyArray<{ readonly id?: string; readonly spot: Spot; readonly commit: string; readonly body: string; readonly detail?: string; readonly drafted: boolean; readonly forkOf?: string; readonly host?: { readonly id: number; readonly url: string } }>,
): Effect.Effect<{ readonly error: string } | { readonly logged: ReadonlyArray<ReviewComment> }, never, IdentityService | Harnesses> =>
  Effect.gen(function* () {
    const { identity, nameRef } = yield* IdentityService;
    const name = yield* SubscriptionRef.get(nameRef);
    // said through an agent's tool call: that agent and its conversation; from the page, neither
    const acting = yield* actingNow;
    const out: Array<ReviewComment> = [];
    for (const [index, entry] of said.entries()) {
      const comment: ReviewComment = {
        // a draft's own id: said again after a stop half way, it is the same comment
        id: entry.id ?? randomUUID(),
        ticketId: found.ticket.id,
        author: identity.pubkey,
        authorName: name,
        ...entry.spot,
        commit: entry.commit,
        body: entry.body,
        ...(entry.detail !== undefined ? { detail: entry.detail } : {}),
        ...(entry.drafted ? { drafted: true } : {}),
        ...(entry.forkOf !== undefined ? { forkOf: entry.forkOf } : {}),
        ...(entry.host ? { host: entry.host } : {}),
        ...actingFields(acting),
        ts: Date.now() + index,
      };
      const logged = yield* found.room.comment(comment).pipe(
        Effect.as(true),
        Effect.catchTag("NotWritable", () => Effect.succeed(false)),
      );
      if (!logged) return { error: `the room's log refused it${entry.host ? ` — it is on the pull request: ${entry.host.url}` : ""}` };
      out.push(comment);
    }
    return { logged: out };
  });

/** A comment said at once, apart from any review — GitHub's "Add single
 *  comment": onto the open pull request first, when there is one (a refusal
 *  there leaves nothing half-said), then on the room's log. */
export const sayComment = (ticketId: string, spot: Spot, commit: string, body: string, shownAs: string | null, from: SaidFrom = { page: true }) => one(ticketId, sayOnce(ticketId, spot, commit, body, shownAs, from));
const sayOnce = Effect.fn("ReviewTalk.say")(function* (ticketId: string, spot: Spot, commit: string, body: string, shownAs: string | null, from: SaidFrom) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { error: `no review ticket ${ticketId} in any room here` } satisfies HostWrite;
  const text = body.trim();
  if (saysNothing(text)) return { error: "Write the comment first." } satisfies HostWrite;
  const refuses = yield* roomRefuses(found);
  if (refuses) return { error: refuses } satisfies HostWrite;
  const to = yield* hostFor(found, shownAs, from);
  if ("refused" in to) return { error: to.refused } satisfies HostWrite;
  let host: { readonly id: number; readonly url: string } | undefined;
  let shown: LineComment | undefined;
  if ("host" in to) {
    const posted = yield* withHost(to.permit, to.host.comment(to.link, to.number, spot, commit, text));
    if ("error" in posted) return posted satisfies HostWrite;
    if (posted.comment) {
      shown = posted.comment;
      host = { id: Number(posted.comment.id), url: posted.comment.url };
    }
  }
  const result = yield* logComments(found, [{ spot, commit, body: text, drafted: false, ...(host ? { host } : {}) }]);
  if ("error" in result) return { error: result.error } satisfies HostWrite;
  return { ok: true as const, comment: shown ?? asShown(result.logged[0]!) } satisfies HostWrite;
});

/** A finish from the page: its own id, and the pending comments it saw. */
export interface Finish {
  readonly id: string;
  readonly pending: ReadonlyArray<string>;
}

const short = (commit: string) => commit.slice(0, 7);

/** Finish the reader's review: every pending comment said — on the open pull
 *  request as one review with their verdict and words (GitHub's "Submit
 *  review"), then in the room as theirs. With no pull request, or on their
 *  own, the comments are said in the room alone — and a verdict or words on
 *  the whole, having nowhere to go, are refused rather than lost. A refusal
 *  anywhere leaves the review pending, all of it; a finish that stops after
 *  the host has it resumes in the room without writing to the host again.
 *  The review is of one commit: `commit`, the one the page shows (else the
 *  one its comments were written at) — comments written at another are
 *  refused until the reader confirms where they sit. One at a time per review.
 *  From the page a finish names itself and the pending comments it saw
 *  (`seen`): sent again once done, it is not said again; finding the review
 *  changed under it (finished elsewhere, comments come or gone), it is
 *  refused for the reader to look again. */
export const submitReview = (ticketId: string, verdict: Verdict, body: string, commit: string | null, shownAs: string | null, seen: Finish | null = null, from: SaidFrom = { page: true }) =>
  one(ticketId, submitOnce(ticketId, verdict, body, commit, shownAs, seen, from));
const submitOnce = Effect.fn("ReviewTalk.submit")(function* (ticketId: string, verdict: Verdict, body: string, commit: string | null, shownAs: string | null, seen: Finish | null, from: SaidFrom) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { error: `no review ticket ${ticketId} in any room here` } satisfies SubmitResult;
  const mine = yield* draftsOf(ticketId);
  const refuses = yield* roomRefuses(found);
  if (refuses) return { error: refuses } satisfies SubmitResult;
  const sayAll = (drafts: ReadonlyArray<DraftComment>) =>
    logComments(found, drafts.map((draft) => ({ id: draft.id, spot: spotOf(draft), commit: draft.commit, body: draft.body, ...(draft.detail !== undefined ? { detail: draft.detail } : {}), drafted: draft.drafted === true, ...(draft.forkOf !== undefined ? { forkOf: draft.forkOf } : {}), ...(draft.host ? { host: draft.host } : {}) })));
  const done = (ids: ReadonlyArray<string>, finished: string | null = null) => setDrafts(ticketId, (drafts) => drafts.filter((draft) => !ids.includes(draft.id)), finished);

  // an earlier finish that stopped after the host had it: the room is told
  // first — its review, words and verdict are on the host already, never
  // sent again — and whatever this finish brings is a review of its own
  const halfSaid = mine.filter(isPosted);
  if (halfSaid.length > 0) {
    const result = yield* sayAll(halfSaid);
    if ("error" in result) {
      // onHost speaks of this finish only: true when it is the earlier one
      // sent again, never for a new one, whose words and verdict are kept
      const again = seen !== null && (yield* finishedOf(ticketId)).includes(seen.id);
      return again
        ? ({ error: `${result.error} — the review is on the pull request already; finishing again with no words or verdict tells the room`, onHost: true as const } satisfies SubmitResult)
        : ({ error: `The earlier review is on the pull request, but the room has not taken it yet (${result.error}). Nothing of this finish was sent — try again once the room takes it.` } satisfies SubmitResult);
    }
    yield* done(halfSaid.map((draft) => draft.id));
  }
  const recovered = halfSaid.length;
  const recoveredIds = new Set(halfSaid.map((draft) => draft.id));

  const pending = mine.filter(isPending);
  const text = body.trim();
  if (seen !== null) {
    // this very finish again (a retry): done already, nothing said twice
    if ((yield* finishedOf(ticketId)).includes(seen.id)) return { ok: true as const, said: recovered, ...(recovered === 0 ? { already: true as const } : {}) } satisfies SubmitResult;
    const now = new Set(pending.map((draft) => draft.id));
    const saw = seen.pending.filter((id) => !recoveredIds.has(id));
    if (saw.length !== now.size || saw.some((id) => !now.has(id)))
      return { error: `${recovered > 0 ? `The earlier review is in the room now (${recovered} comment(s), on the pull request already). ` : ""}The review changed since the page last read it — finished elsewhere, or comments added or deleted. Look again, then finish it.` } satisfies SubmitResult;
  } else if (recovered > 0 && (pending.length > 0 || text.length > 0 || verdict !== "comment")) {
    // from the agent, words or a verdict here may be the earlier review's sent again: asked, never assumed
    return {
      error: `The earlier review is in the room now: ${recovered} comment(s), on the pull request already with its words and verdict. Nothing else was sent — if these words, this verdict or the comments pending are a new review, finish it again.`,
    } satisfies SubmitResult;
  }
  // only the room was left to tell
  if (recovered > 0 && pending.length === 0 && text.length === 0 && verdict === "comment") return { ok: true as const, said: recovered } satisfies SubmitResult;
  const to = yield* hostFor(found, shownAs, from);
  if ("refused" in to) return { error: to.refused } satisfies SubmitResult;
  if ("roomOnly" in to) {
    if (verdict !== "comment") return { error: `Cannot ${verdict === "approve" ? "approve" : "request changes"} here — ${to.roomOnly.replace(/\.$/, "")}. A verdict on the ticket itself goes through the agent.` } satisfies SubmitResult;
    if (text.length > 0) return { error: `Words on the whole have nowhere to go here — ${to.roomOnly.replace(/\.$/, "")}. Put them on a line, or give a verdict on the ticket through the agent; nothing was said.` } satisfies SubmitResult;
    if (pending.length === 0) return { error: "Nothing to finish: no comments pending." } satisfies SubmitResult;
    // said by their own ids: a stop half way and a second go say each once
    const result = yield* sayAll(pending);
    if ("error" in result) return { error: result.error } satisfies SubmitResult;
    yield* done(pending.map((draft) => draft.id), seen?.id ?? null);
    return { ok: true as const, said: recovered + pending.length, roomOnly: to.roomOnly } satisfies SubmitResult;
  }

  // on the host a comment needs a line of the commit reviewed: each where its
  // code stands now; one whose code changed waits to be kept on its file,
  // moved or deleted (said in the room only, each is followed as it is read)
  const follow = yield* followComments(found, pending.map(toFollow));
  const placed = pending.map((draft) => placedAt(draft, follow.followed.get(draft.id)));

  // one must in the review asks for changes: the review does, the host having
  // one verdict for all of it — and an approval cannot go with it
  const musts = pending.filter((draft) => asksForChanges(draft.body)).length;
  if (musts > 0 && verdict === "approve") return { error: `${musts === 1 ? "A must comment" : `${musts} must comments`} cannot go with an approval: request changes, or soften ${musts === 1 ? "it" : "them"}.` } satisfies SubmitResult;
  const asked: Verdict = musts > 0 ? "request-changes" : verdict;
  // the comments say what should change; with none, the words must
  if (asked === "request-changes" && text.length === 0 && pending.length === 0) return { error: `Say what should change — ${to.host.name} asks for it.` } satisfies SubmitResult;
  if (verdict === "comment" && text.length === 0 && pending.length === 0) return { error: "Write something, or add comments first." } satisfies SubmitResult;
  // the one commit the review is of — the branch's now, once its comments are followed there; every comment in it there
  const written = [...new Set(placed.map((draft) => draft.commit))];
  let at = follow.head ?? commit ?? (written.length === 1 ? written[0]! : null);
  if (at === null && written.length === 0) {
    const diff = yield* reviewHunks(found);
    if ("error" in diff) return { error: `cannot read the review's code here: ${diff.error}` } satisfies SubmitResult;
    at = diff.commit;
  }
  // held back, all of it, until each whose code changed is kept on its file, moved, or deleted
  const elsewhere = at === null ? placed : placed.filter((draft) => draft.outdated !== undefined || draft.commit !== at);
  if (at === null || elsewhere.length > 0)
    return {
      error:
        at !== null && elsewhere.every((draft) => draft.outdated !== undefined)
          ? `${elsewhere.length} comment(s) in the review are on code that changed since they were written: keep each on its file, move it to other lines, or delete it, then finish the review.`
          : `${elsewhere.length} comment(s) in the review were written on ${at === null ? "different commits" : `another commit than ${commit ? "the one the page shows" : "the others"} (${short(at)})`}: keep or delete each, then finish the review.`,
      held: elsewhere.map((draft) => draft.id),
    } satisfies SubmitResult;
  const sent = yield* withHost(
    to.permit,
    to.host.submit(to.link, to.number, {
      verdict: asked,
      body: text,
      commit: at,
      comments: placed.map((draft) => ({ ...spotOf(draft), body: draft.body })),
    }),
  );
  if ("error" in sent) return sent satisfies SubmitResult;
  // each pending comment with its copy on the host, matched by where it sits and what it says
  const unclaimed = [...sent.comments];
  const posted = placed.map(({ outdated: _outdated, ...draft }): DraftComment => {
    const index = unclaimed.findIndex((hosted) => sameComment(hosted, draft));
    const copy = index === -1 ? undefined : unclaimed.splice(index, 1)[0];
    return { ...draft, status: "posted", ...(copy ? { host: { id: Number(copy.id), url: copy.url } } : {}) };
  });
  // the host has it: kept as posted until the room has it too, and the
  // finish recorded as done in the same write
  yield* setDrafts(ticketId, (drafts) => drafts.map((draft) => posted.find((candidate) => candidate.id === draft.id) ?? draft), seen?.id ?? null);
  const result = yield* sayAll(posted);
  if ("error" in result) return { error: `${result.error} — the review is on the pull request with its words and verdict; finishing again with none tells the room without posting it twice`, onHost: true as const } satisfies SubmitResult;
  yield* done(posted.map((draft) => draft.id));
  return { ok: true as const, said: recovered + pending.length, ...(sent.url ? { url: sent.url } : {}), ...(asked !== verdict ? { changesRequested: true as const } : {}) } satisfies SubmitResult;
});

/** Keep comments not said yet where their code stands now: each followed to
 *  the branch's commit (ReviewFollow), and one whose code changed kept on its
 *  file — the agent's 'keep' and the page's "Keep on the file". One whose file
 *  the change no longer has is refused, to delete. */
export const keepDrafts = (ticketId: string, ids: ReadonlyArray<string>) => one(ticketId, keepOnce(ticketId, ids));
const keepOnce = Effect.fn("ReviewTalk.keep")(function* (ticketId: string, ids: ReadonlyArray<string>) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { done: 0, failed: ids.map((id) => ({ id, error: `no review ticket ${ticketId} in any room here` })) } satisfies DraftsResult;
  const diff = yield* reviewHunks(found);
  if ("error" in diff) return { done: 0, failed: ids.map((id) => ({ id, error: `cannot read the review's code here: ${diff.error}` })) } satisfies DraftsResult;
  const mine = (yield* draftsOf(ticketId)).filter((draft) => ids.includes(draft.id) && !isPosted(draft));
  const follow = yield* followComments(found, mine.map(toFollow));
  const failed: Array<{ readonly id: string; readonly error: string }> = ids.filter((id) => !mine.some((draft) => draft.id === id)).map((id) => ({ id, error: "no such comment waiting" }));
  const kept = new Map<string, DraftComment>();
  for (const draft of mine) {
    const { outdated: _outdated, ...now } = placedAt(draft, follow.followed.get(draft.id));
    const reason = placeComment(diff.hunks, spotOf(now));
    if (reason) failed.push({ id: draft.id, error: `${reason} — delete it` });
    else kept.set(draft.id, { ...now, commit: diff.commit });
  }
  if (kept.size > 0) yield* setDrafts(ticketId, (drafts) => drafts.map((draft) => kept.get(draft.id) ?? draft));
  return { done: kept.size, failed } satisfies DraftsResult;
});

/** Put a comment not said yet on other lines of the review's code now — one
 *  whose code changed, moved to where it belongs. Refused where the diff
 *  cannot place it, as a new comment would be. */
export const moveDraft = (ticketId: string, id: string, spot: Spot) => one(ticketId, moveOnce(ticketId, id, spot));
const moveOnce = Effect.fn("ReviewTalk.move")(function* (ticketId: string, id: string, spot: Spot) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { done: 0, failed: [{ id, error: `no review ticket ${ticketId} in any room here` }] } satisfies DraftsResult;
  const draft = (yield* draftsOf(ticketId)).find((candidate) => candidate.id === id && !isPosted(candidate));
  if (!draft) return { done: 0, failed: [{ id, error: "no such comment waiting" }] } satisfies DraftsResult;
  const diff = yield* reviewHunks(found);
  if ("error" in diff) return { done: 0, failed: [{ id, error: `cannot read the review's code here: ${diff.error}` }] } satisfies DraftsResult;
  const reason = placeComment(diff.hunks, spot);
  if (reason) return { done: 0, failed: [{ id, error: reason }] } satisfies DraftsResult;
  const moved = placedAt(draft, { spot: spotOf(spot), commit: diff.commit });
  yield* setDrafts(ticketId, (drafts) => drafts.map((candidate) => (candidate.id === id ? moved : candidate)));
  return { done: 1, failed: [] } satisfies DraftsResult;
});

/** A comment said in the room, as the page shows one. */
const asShown = (comment: ReviewComment & { readonly outdated?: Outdated }): LineComment & { readonly hostId?: string } => ({
  id: comment.id,
  author: { login: comment.authorName },
  body: comment.body,
  ...spotOf(comment),
  url: comment.host?.url ?? "",
  at: new Date(comment.ts).toISOString(),
  ...(comment.drafted ? { drafted: true as const } : {}),
  ...(comment.detail !== undefined ? { detail: comment.detail } : {}),
  ...(comment.forkOf !== undefined ? { forkOf: comment.forkOf } : {}),
  ...(comment.host ? { hostId: String(comment.host.id) } : {}),
  ...(comment.outdated ? { outdated: comment.outdated } : {}),
});

const asDraft = (draft: DraftComment & { readonly outdated?: Outdated }): DraftView => ({
  id: draft.id,
  commit: draft.commit,
  ...(isPosted(draft) ? { posted: true as const } : {}),
  ...spotOf(draft),
  body: draft.body,
  ...(draft.detail !== undefined ? { detail: draft.detail } : {}),
  ...(draft.drafted ? { drafted: true as const } : {}),
  ...(draft.forkOf !== undefined ? { forkOf: draft.forkOf } : {}),
  ...(draft.outdated ? { outdated: draft.outdated } : {}),
});

/** The comments on a review collagen holds, for the page: the AI's drafts and
 *  the pending review here, and what has been said in the room — each where
 *  its code stands on the branch now (ReviewFollow). */
export const talkView = Effect.fn("ReviewTalk.view")(function* (ticketId: string) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { drafts: [], pending: [], said: [] } satisfies TalkView;
  const mine = yield* draftsOf(ticketId);
  const said = (yield* SubscriptionRef.get(found.room.comments)).filter((comment) => comment.ticketId === ticketId);
  // one on the host already stays as it went there
  const { followed } = yield* followComments(found, [...mine.filter((draft) => !isPosted(draft)), ...said].map(toFollow));
  const now = <T extends Spot & { readonly id: string; readonly commit: string }>(record: T) => placedAt(record, followed.get(record.id));
  // half said (on the host, not yet in the room) still reads as pending: finishing again completes it
  return {
    drafts: mine.filter(isAi).map((draft) => asDraft(now(draft))),
    pending: mine.filter((draft) => isPending(draft) || isPosted(draft)).map((draft) => asDraft(now(draft))),
    said: said.map((comment) => asShown(now(comment))),
  } satisfies TalkView;
});
