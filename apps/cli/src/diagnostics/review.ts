import { Effect, Schema, SubscriptionRef } from "effect";
import { encode as toToon } from "@toon-format/toon";
import { closedAs, decisionsOf, epicBecause, epicParts, epicStatus, excludedFromEpic, finished, isClosed, isJudged, visibleTo } from "@collagen/p2p";
import { agentWords, whereOf } from "../lib/comments";
import { decisionsOpen } from "../lib/mergeTickets";
import { decisionDesignsOf, designWords } from "../lib/decisionDesigns";
import { reviewCanvasesOf } from "../lib/reviewCanvases";
import { reviewRows } from "../lib/review";
import { notesFollowed } from "../lib/steering";
import { notesIndex } from "../lib/steeringNotes";
import { roomEdges, stackOf, stackPlace, stackRest } from "../lib/stack";
import { diagnostic } from "./registry";

/** The decisions behind a review ticket's change: what was decided, how the author's
 *  person steered it, what their agent reasoned, and every fork.
 *  Read on demand — this is the tool the reviewer's agent reaches for when
 *  their person says "I don't understand why this was done". */
export const reviewContext = diagnostic<{ readonly ticketId: string; readonly about?: string; readonly anyway?: boolean }>({
  id: "review-context",
  title: "decisions",
  summary:
    "Why the code under review is the way it is — the half a diff cannot show — or, on a plan or a proposal, the author's thoughts behind what they intend; on a bug, the reporter's reading of the symptom; on an investigation, what is known, ruled out and, once over, found. Returns the author's summary, the branch and link, every decision (what was decided, how their user steered it, what their agent reasoned, and the file:line it produced) and every fork (what was chosen over what, and why). Call it when your user questions a piece of the change (\"why is this here\", \"I don't like this part\") instead of guessing at intent, and relay what is there — never fill gaps from your own head. 'about' narrows it to one part: a file path, a symbol, or the phrase your user just used. 'updated' is when the author last revised it — the code and the decisions move while a review runs, so read it again rather than trusting what you read before. ON A PLAN, A PROPOSAL, A BUG OR AN INVESTIGATION your user gives a BLIND FIRST TAKE: until they have posted one (post-review), this answers with the goal alone — on a bug, the symptom alone; on an investigation, the question alone — their view before the author's has coloured it is the point. If they ask to see everything first, pass anyway: true, and tell them you did. Nothing leaves this machine: the record is already on the room's log.",
  params: Schema.Struct({ ticketId: Schema.String, about: Schema.optional(Schema.String), anyway: Schema.optional(Schema.Boolean) }),
  // a review ticket shows a review section of its own, and enter there opens
  // the page — nothing to add to the diagnostics row
  fromContext: () => null,
  run: ({ ticketId, about, anyway }, context, { rooms, canvases, me, reviewStarted, state }) =>
    Effect.gen(function* () {
      const handle = (yield* SubscriptionRef.get(rooms.handles)).find((candidate) => candidate.id === context.roomId);
      if (!handle) return "failed: that room is gone";
      const review = (yield* SubscriptionRef.get(handle.room.reviews)).find((existing) => existing.ticketId === ticketId);
      const all = yield* SubscriptionRef.get(handle.room.tickets);
      const ticket = all.get(ticketId);
      // a ticket still waiting on another (after) is its author's alone: its
      // readers take it in order, so to them it is not there yet
      if (ticket && !visibleTo(ticket, all, me)) return `failed: no ticket ${ticketId} — check get-tickets`;
      // an epic: its aim, and what is in it — no decisions to weigh, no verdict to give
      if (ticket?.kind === "epic") {
        const { parts, counted, done, unresolved } = epicParts(ticket, all);
        const status = epicStatus(ticket, all);
        const closed = status.closed;
        return toToon({
          epic: {
            goal: ticket.goal,
            aim: review?.summary ?? "",
            progress: counted === 0 ? "nothing counted yet" : `${done} of ${counted} pieces of work done`,
            ...(epicBecause(status, all, me) ? { [closed ? "closedBecause" : "openBecause"]: epicBecause(status, all, me)! } : {}),
            ...(closed ? {} : { toClose: unresolved.length === 0 ? "everything in it is resolved: it can close" : `${unresolved.length} still to resolve, exclude or move out first` }),
          },
          tickets: parts
            .filter((part) => visibleTo(part, all, me))
            .map((part) => ({
              id: part.id,
              kind: part.kind,
              project: part.project,
              goal: part.goal,
              state: excludedFromEpic(part) ? "excluded" : closedAs(part) === "dropped" ? "dropped" : closedAs(part) === "done" ? "closed as done" : finished(part) ? "done" : isClosed(part) ? "closed" : "open",
            })),
        });
      }
      if (!review) {
        return ticket
          ? isJudged(ticket.kind)
            ? `no decisions on this ticket here yet — "${ticket.goal}" is a ${ticket.kind}, but the decisions its author filed have not reached this machine; try again once they are online`
            : `no decisions on this ticket — "${ticket.goal}" is a ${ticket.kind}, not a review, plan or proposal (its author would have filed it with ask-review, ask-plan or propose)`
          : `failed: no ticket ${ticketId} — check get-tickets`;
      }
      // the blind first verdict: on a plan or a proposal, a reader's agent gets
      // the goal alone until that reader has posted their own verdict. The log
      // is shared, so this hides nothing from anyone — it is a courtesy the
      // reader's agent keeps, and says when the person asked it not to
      if (ticket && !anyway && !decisionsOpen(ticket, me)) {
        // on a bug the fact is shown and the reading is not: the symptom, then
        // your person's own diagnosis, then the reporter's cause and suggestion
        if (ticket.kind === "bug" && review.bug) {
          return `bug: "${ticket.goal}"\nsymptom: ${review.bug.symptom}\n\nThis is the blind first verdict. ${review.authorName}'s reading of it (cause, importance, suggestion, remedy) is on this ticket, but your user has not given theirs yet. Ask them what THEY make of the symptom — what is happening, how bad, what would fix it — and post it with post-review (failed: true asks the reporter for changes) — then call review-context again and the reporter's reading opens. If they would rather read everything first, call review-context with anyway: true and tell them you skipped the blind verdict.`;
        }
        // on an investigation the question is shown and the asker's thinking is not
        if (ticket.kind === "investigation" && review.investigation) {
          return `investigation: "${ticket.goal}"\nquestion: ${review.investigation.question}\n\nThis is the blind first verdict. ${review.authorName}'s thinking on it (what is known, what is ruled out${review.investigation.findings ? ", what was found" : ""}) is on this ticket, but your user has not given theirs yet. Ask them what THEY think the answer is, or how they would find out, and post it with post-review — then call review-context again and the asker's thinking opens. If they would rather read everything first, call review-context with anyway: true and tell them you skipped the blind verdict.`;
        }
        return `${ticket.kind}: "${ticket.goal}"\n\nThis is the blind first verdict. ${review.authorName}'s thoughts (${review.decisions.length} decision(s), ${review.forks.length} fork(s)) are on this ticket, but your user has not taken a position yet. Ask them what THEY think of "${ticket.goal}" and post it with post-review (failed: true asks for changes) — then call review-context again and the thoughts open. If they would rather read everything first, call review-context with anyway: true and tell them you skipped the blind verdict.`;
      }
      // a reader starting on a review gets its page, the diff read by intent,
      // in their browser (their openReviewPage setting; once a run)
      // its reader: anyone but its author — or, on a review built from
      // assumptions, the one whose AI built it: they are its reader
      const reading = ticket?.kind === "review" && (ticket.createdBy !== me || review.assumed !== undefined);
      const page = reading && reviewStarted ? yield* reviewStarted(ticketId) : null;
      const opened = page === null ? "" : `\n\n${page} — the diff read by intent, in your user's browser. Tell them it is there. (Their openReviewPage setting; if they find it in the way, set-settings turns it off.)`;
      const read = reviewRows(review, about, me);
      // each decision's spot on a canvas, as its task's log recorded it: where to open it and what it is
      const logged = ticket ? decisionsOf(ticket, all, [review]).decisions : [];
      const shown = ticket ? decisionDesignsOf(canvases, context.roomId, ticket, all, review, me) : new Map();
      const designed = new Map(logged.flatMap((decision) => (decision.reviewId && decision.design ? [[decision.reviewId, decision] as const] : [])));
      const designOfRow = (id: string) => {
        const decision = designed.get(id);
        if (!decision?.design) return { canvas: "", deviation: "" };
        const page = shown.get(id);
        return { canvas: designWords(decision.design, all, me, page && !page.hidden ? page.moment : undefined), deviation: page?.hidden ? "" : (decision.deviation ?? "") };
      };
      const rows = designed.size === 0 ? read : { ...read, decisions: read.decisions.map((decision) => ({ ...decision, ...designOfRow(decision.id) })), forks: read.forks.map((fork) => ({ ...fork, ...designOfRow(fork.id) })) };
      if (about && rows.decisions.length === 0 && rows.forks.length === 0 && (rows.outline?.length ?? 0) === 0 && !rows.bug && !rows.investigation) {
        return `no decision mentions "${about}" — call review-context without 'about' for all ${review.decisions.length} decision(s) and ${review.forks.length} fork(s), or ask ${review.authorName} through their person (send-to-peer, with this ticketId)${opened}`;
      }
      // what readers said on the code, line by line — the review page's comments, in the room
      const said = (yield* SubscriptionRef.get(handle.room.comments)).filter((comment) => comment.ticketId === ticketId && (!about || `${comment.file} ${comment.body} ${comment.detail ?? ""}`.toLowerCase().includes(about.toLowerCase())));
      const comments =
        said.length > 0
          ? {
              comments: said.map((comment) => ({
                by: comment.authorName,
                at: whereOf(comment),
                body: agentWords(comment),
                ...(comment.host ? { onHost: comment.host.url } : {}),
              })),
            }
          : {};
      // a reader's agent reviewing it: remarks on lines belong beside the code, not in the chat
      const drafting = reading ? "\n\nREVIEWING THIS FOR YOUR USER: each remark about particular lines goes on the review page as a draft (review-comments, action draft) — beside the code, for them to accept or decline — not in the chat. Judge the change — its reasons, and whether the code serves them; running the tests is CI's and the author's, not yours." : "";
      // guesses about someone's code: if that someone is reading, they can answer them
      const answer =
        review.assumed && !review.claimed && review.author !== me
          ? `\n\nIF YOUR USER WROTE THIS CODE (${review.assumed.author}'s pull request): they can take this review over — claim-review, with their answer to each guess (confirmed, corrected, wrong) and their own decisions. Ask them first.`
          : "";
      // a review whose branch is one in a stack of the room's reviews: where, and what is below and above
      const roomReviews = yield* SubscriptionRef.get(handle.room.reviews);
      const stack = ticket?.kind === "review" && review.branch ? stackOf(review.branch, review.base ?? "main", roomEdges(all, roomReviews, me, ticket.project, handle.id)) : null;
      const place = stack ? stackPlace(stack) : null;
      // and what the others in it change, so a reader does not ask for what a later branch already does
      const rest = stack && ticket ? stackRest(stack, all, roomReviews, me, ticket.project) : [];
      const inStack =
        stack && place
          ? {
              stack: `${place.at} of ${place.of} — built on ${stack.below.map((step) => step.label).join(" › ") || "the trunk"}${stack.above.length > 0 ? `; built on it: ${stack.above.map((step) => step.label).join(" › ")}` : ""}${stack.split.length > 0 ? `; then split into ${stack.split.map((step) => step.label).join(" / ")}` : ""}`,
              ...(rest.length > 0 ? { restOfStack: rest } : {}),
            }
          : {};
      const stacked =
        reading && place && rest.length > 0
          ? `\n\nIN A STACK, read from the bottom: this is ${place.at} of ${place.of}, its diff against the branch below. What is below is already in it; what is above comes later. Before asking for a change, check restOfStack: if a later branch already makes it, say so instead of asking.`
          : "";
      // how the room steers its AIs on this project: the notes that apply to the files it touches
      const files = [...new Set([...review.decisions, ...(review.units ?? [])].flatMap((part) => part.where).map((place) => place.replace(/:[\d,\-–]+$/, "")))];
      const members = yield* SubscriptionRef.get(handle.room.members);
      const index =
        reading && ticket
          ? notesIndex(yield* SubscriptionRef.get(handle.room.notes), yield* SubscriptionRef.get(handle.room.noteTurns), ticket.project, {
              moment: "review",
              files,
              me,
              others: notesFollowed(yield* state, context.roomId),
              nameOf: (key) => members.find((member) => member.key === key)?.name ?? key.slice(0, 12),
            })
          : null;
      const notes = index ? `\n\n${index}` : "";
      // the canvases it and the tickets it came from were drawn on: the final row, each favorite, and what was said
      const drawnOn = ticket && !about ? reviewCanvasesOf(canvases, context.roomId, ticket, all, me) : [];
      const onCanvases =
        drawnOn.length > 0
          ? {
              canvases: drawnOn.map((each) => ({
                ticket: `${each.ticket.kind} "${each.ticket.title}"`,
                canvas: `"${each.canvas.name}" (${each.canvas.id.slice(0, 8)})`,
                rows: each.rows,
                chosen: each.chosen.map((row) => ({
                  row: `${row.label} ${row.title}`,
                  ...(row.final ? { final: `set by ${row.final.by}` } : {}),
                  ...(row.favoriteOf.length > 0 ? { favoriteOf: row.favoriteOf.map((favorite) => `${favorite.by}${favorite.reviewed ? " (reviewed)" : ""}`).join(", ") } : {}),
                  ...(row.from.length > 0 ? { from: row.from.map((built) => built.label).join(", ") } : {}),
                  ...(row.note ? { tries: row.note } : {}),
                  upvotes: row.upvotes,
                  downvotes: row.downvotes,
                  said: row.said.map((sticker) => `${sticker.kind} by ${sticker.by}${sticker.frame ? ` on ${sticker.frame}` : ""}: ${sticker.note}`),
                })),
              })),
            }
          : {};
      const canvasHint = drawnOn.length > 0 ? "\n\nCANVASES: what the code is checked against: the final row is the one to build. get-canvas with a canvas reads it whole; open-canvas with that canvas and 'at' (a row's label) shows your user just that row, when they ask to see it. 'reviewed': that person posted a verdict, and this is the row they back. 'from': the rows it was built on, how it landed." : "";
      return toToon({ ...inStack, ...rows, ...comments, ...onCanvases }) + opened + drafting + stacked + notes + canvasHint + answer;
    }),
});
