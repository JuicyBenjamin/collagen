import { Canvases, canvasSelf } from "./Canvases";
import { existsSync, readFileSync } from "node:fs";
import { extname, isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect, Layer, SubscriptionRef } from "effect";
import { HttpRouter, HttpServerResponse, type HttpServerRequest } from "effect/http";
import { closedAs, isClosed, logOf, noteNow, roomProjects, shortRoomId, taskOf, visibleTo, visualReferences, type LoggedDecision, type NoteTurn, type ReviewComment, type ReviewContext, type ReviewVisual, type SteeringNote, type Ticket } from "@collagen/p2p";
import { defaultBranchOf, gitDir, repoWebUrl } from "../lib/gitInfo";
import { firstRef, run } from "../lib/gitRun";
import type { DecisionDesign, HostView, HostWrite, ReviewCanvas, ReviewPageData, ReviewPageHead, SinceResult, Verdict, WholeFileResult, YourReview } from "@collagen/review-web/data";
import { parseDiff } from "../lib/reviewView";
import { boardPath, canvasPath, ticketPath, TICKET_SHORT } from "../lib/pageAddress";
import { blockIssue, yourFinish } from "../lib/review";
import { agentOfLabel } from "../lib/agents";
import { decisionDesignsOf } from "../lib/decisionDesigns";
import { reviewCanvasesOf } from "../lib/reviewCanvases";
import { importsAmong } from "../lib/imports";
import { groupByUnit, uncovered, type Imports } from "../lib/units";
import { isStory, isTest } from "../lib/tests";
import { isLockfile } from "../lib/lockfiles";
import { isTranslation, languageOf } from "../lib/translations";
import { isMigration } from "../lib/migrations";
import { roomEdges, stackOf, type Edge } from "../lib/stack";
import { IdentityService } from "./Identity";
import { hostOf, type HostPull, type RepoHost } from "./RepoHost";
import { Rooms } from "./Rooms";
import { StateStore } from "./StateStore";
import { shownShows } from "../lib/shows";

// The review page's data: the diff of a review ticket's branch, read from
// the reviewer's own clone, laid out under the decisions (lib/reviewView). Served
// by the running instance beside /mcp, on loopback, read-only — a take still
// goes back through the person's agent (post-review), one path into the log.

/** Where `branch` left the nearest of `refs` (bases it may sit on):
 *  their merge-bases with it, the one each other is an ancestor of — a stale
 *  copy of a base, or a base merged elsewhere since, left it earlier. Where
 *  they part ways, the first's. With the ref it came from, for the reason. */
const leftAt = (path: string, refs: ReadonlyArray<string>, branch: string) =>
  Effect.gen(function* () {
    const points = (yield* Effect.forEach(refs, (ref) => run("git", ["merge-base", ref, branch], path, 5_000).pipe(Effect.map((out) => ({ ref, at: out?.trim() ?? "" }))))).filter((point) => point.at.length > 0);
    const first = points[0];
    if (!first || points.length === 1) return first ?? null;
    const nearest = (yield* run("git", ["merge-base", "--independent", ...new Set(points.map((point) => point.at))], path, 5_000))?.trim().split("\n") ?? [];
    return nearest.length === 1 ? (points.find((point) => point.at === nearest[0]) ?? first) : first;
  });

/** The diff of a branch against its base from the clone at `path`: fetch
 *  first (the reviewer may not have the branch yet), then the refs as they
 *  are, local and origin's. The base is where the branch left it — read
 *  against the freshest copy of it, and against `elsewhere` (the default
 *  branch; where the base was merged, when its own tip is no longer under
 *  the branch), so a branch rebased over other work shows its own changes
 *  alone. Null with the reason when it cannot. */
const fromClone = (path: string, base: string, branch: string, fetch = true, pullRef?: (pull: number) => string, merged?: Effect.Effect<string | null>) =>
  Effect.gen(function* () {
    if (!gitDir(path)) return { diff: null, why: `${path} is not a git repository` };
    // best effort: offline, or a remote that needs a password, still has whatever is local
    if (fetch) yield* run("git", ["fetch", "--quiet", "--no-tags", "origin"], path, 20_000);
    // a pull request from a fork has its head on the fork: its host keeps it
    // in this repository too (its pullRef), read here as origin/pr/<n>
    const pullMatch = /^pr\/(\d+)$/.exec(branch);
    if (fetch && pullMatch && pullRef) yield* run("git", ["fetch", "--quiet", "--no-tags", "origin", `+${pullRef(Number(pullMatch[1]))}:refs/remotes/origin/pr/${pullMatch[1]}`], path, 20_000);
    const branchRef = yield* firstRef(path, [branch, `origin/${branch}`]);
    if (!branchRef) return { diff: null, why: `the branch ${branch} is not in your clone at ${path}, nor on its origin` };
    const own = (yield* Effect.forEach([base, `origin/${base}`], (ref) => firstRef(path, [ref]))).filter((ref): ref is string => ref !== null);
    // the base's tip under the branch: it is where the branch sits, nothing moved
    const under = own.length > 0 && (yield* run("git", ["merge-base", "--is-ancestor", own[0]!, branchRef], path, 5_000)) !== null;
    const into = under || !merged ? null : yield* merged;
    const fallback = defaultBranchOf(path);
    const elsewhere = [...(into ? [`origin/${into}`] : []), ...(fallback && fallback !== base ? [`origin/${fallback}`] : [])];
    const refs = [...own, ...(yield* Effect.forEach(elsewhere, (ref) => firstRef(path, [ref]))).filter((ref): ref is string => ref !== null)];
    if (own.length === 0 && !into) return { diff: null, why: `the base ${base} is not in your clone at ${path}, nor on its origin` };
    const left = yield* leftAt(path, refs, branchRef);
    if (!left) return { diff: null, why: `${branch} shares no history with ${base} in ${path}` };
    const diff = yield* run("git", ["diff", "--no-color", "--no-ext-diff", "-U3", `${left.at}..${branchRef}`], path, 30_000);
    const commit = (yield* run("git", ["rev-parse", `${branchRef}^{commit}`], path, 5_000))?.trim() || undefined;
    // where the branch forked: the old side of the diff, what a removed test is read from
    return diff === null ? { diff: null, why: `git diff ${left.ref}...${branchRef} failed in ${path}` } : { diff, why: `${left.ref}...${branchRef} from your clone at ${path}`, commit, forked: left.at };
  });

/** Is `commit` a commit the clone at `path` has? */
export const commitIn = (path: string, commit: string) => run("git", ["cat-file", "-e", `${commit}^{commit}`], path, 5_000).pipe(Effect.map((ok) => ok !== null));

const short = (commit: string) => commit.slice(0, 7);

/** A pull request's diff from the clone at `path`, read by its commits, not
 *  its branch's name — what is left of it once it is merged and its branch
 *  deleted: its last commit (fetched from where its host keeps it, when the
 *  clone lacks it) against the base as it was just before the merge. */
const fromPull = (path: string, pull: HostPull, host: RepoHost, fetch: boolean) =>
  Effect.gen(function* () {
    if (fetch && !(yield* commitIn(path, pull.head))) yield* run("git", ["fetch", "--quiet", "--no-tags", "origin", `+${host.pullRef(pull.number)}:refs/remotes/origin/pr/${pull.number}`], path, 20_000);
    if (!(yield* commitIn(path, pull.head))) return { diff: null, why: `#${pull.number}'s last commit ${short(pull.head)} is not in your clone, nor on ${host.name}` };
    // merged: read against its merge's first parent, the base as it was
    // then, so the merge itself does not hide it (a fast-forward has none:
    // its head is the merge). Diffed from the merge-base, so a squash or a
    // rebase reads the same.
    const before = pull.merged && pull.merged !== pull.head && (yield* commitIn(path, pull.merged)) ? `${pull.merged}^1` : null;
    const baseRef = before ?? (yield* firstRef(path, [pull.base, `origin/${pull.base}`]));
    if (!baseRef) return { diff: null, why: `the base ${pull.base} is not in your clone, nor on its origin` };
    const diff = yield* run("git", ["diff", "--no-color", "--no-ext-diff", "-U3", `${baseRef}...${pull.head}`], path, 30_000);
    if (diff === null) return { diff: null, why: `git diff ${baseRef}...${short(pull.head)} failed in ${path}` };
    // where it forked: the old side of the diff, what a removed test is read from
    const forked = (yield* run("git", ["merge-base", baseRef, pull.head], path, 5_000))?.trim() || undefined;
    return { diff, why: `#${pull.number} (${baseRef === before ? `merged as ${short(pull.merged!)}` : pull.base}...${short(pull.head)}) from your clone at ${path}`, commit: pull.head, forked };
  });

/** Where a review's diff came from, and why when it has none. */
export type ReadDiff =
  | { readonly kind: "clone"; readonly diff: string; readonly why: string; readonly commit: string | undefined; readonly forked: string | undefined }
  | { readonly kind: "host"; readonly diff: string; readonly why: string }
  | { readonly kind: "none"; readonly why: string };

/** A review's diff: its branch against its base in the reader's clone
 *  (`clone`; `noClone` says why there is none), else on its host. When that
 *  holds no change — the branch gone, or merged into the base — the pull
 *  request the review is, by its commits: in the clone, else the host's own
 *  diff of it. An empty diff is none: the reason names what is missing. */
export const readDiff = (
  review: { readonly base?: string; readonly branch?: string; readonly link?: string },
  clone: { readonly path: string } | { readonly noClone: string },
  fetch: boolean,
  host: RepoHost | undefined = review.link ? hostOf(review.link) : undefined,
) =>
  Effect.gen(function* () {
    if (!review.branch) return { kind: "none", why: "this review names no branch" } satisfies ReadDiff;
    const base = review.base ?? "main";
    const branch = review.branch;
    let reason: string;
    // the branch unread (no clone, or not in it): the host may still have it
    let unread = true;
    if ("path" in clone) {
      // the base merged since, by its own pull request: what it went into
      // (asked by the repository, never a link naming the review's own pull request)
      const repo = repoWebUrl(clone.path) ?? (review.link && host?.pullIn(review.link) === null ? review.link : null);
      const merged = host && repo ? host.pull(repo, base).pipe(Effect.map((result) => ("pull" in result && result.pull.merged ? result.pull.base : null))) : undefined;
      const got = yield* fromClone(clone.path, base, branch, fetch, host?.pullRef, merged);
      if (got.diff) return { kind: "clone", diff: got.diff, why: got.why, commit: "commit" in got ? got.commit : undefined, forked: got.forked } satisfies ReadDiff;
      unread = got.diff === null;
      reason = got.diff === null ? got.why : `${branch} has no changes against ${base}`;
    } else reason = clone.noClone;
    if (!host || !review.link) return { kind: "none", why: reason } satisfies ReadDiff;
    const link = review.link;
    const compare = (note: string) =>
      host.compare(link, base, branch).pipe(Effect.map((hosted) => (hosted ? ({ kind: "host", diff: hosted, why: `${base}...${branch} from ${host.name} (${note})` } satisfies ReadDiff) : null)));
    if (!("path" in clone)) {
      const hosted = yield* compare(`no clone: ${reason}`);
      if (hosted) return hosted;
    }
    const named = yield* host.pull(link, branch);
    if ("pull" in named && "path" in clone) {
      // in the clone first: a commit there is what a comment can be drafted on
      const got = yield* fromPull(clone.path, named.pull, host, fetch);
      if (got.diff) return { kind: "clone", diff: got.diff, why: got.why, commit: got.commit, forked: got.forked } satisfies ReadDiff;
      reason = `${reason}; ${got.diff === null ? got.why : `#${named.pull.number} has no changes`}`;
    }
    if (unread && "path" in clone) {
      const hosted = yield* compare(reason);
      if (hosted) return hosted;
    }
    if ("pull" in named) {
      const hosted = yield* host.pullDiff(link, named.pull.number);
      if (hosted) return { kind: "host", diff: hosted, why: `#${named.pull.number} from ${host.name} (${reason})` } satisfies ReadDiff;
    }
    return { kind: "none", why: reason } satisfies ReadDiff;
  });

/** The code a review's branch holds, for reading it as code (type hints,
 *  definitions): the reader's clone of the project, and the branch's ref in
 *  it when it still has one — local first, then origin's, fetched by the
 *  page's data request. Or why there is none, in words for the page. */
export const reviewTree = Effect.fn("ReviewView.tree")(function* (ticketId: string) {
  const rooms = yield* Rooms;
  const store = yield* StateStore;
  for (const handle of yield* SubscriptionRef.get(rooms.handles)) {
    const ticket = (yield* SubscriptionRef.get(handle.room.tickets)).get(ticketId);
    if (!ticket) continue;
    const review = (yield* SubscriptionRef.get(handle.room.reviews)).find((candidate) => candidate.ticketId === ticketId);
    if (!review?.branch) return "this review names no branch";
    const project = roomProjects(yield* store.get, handle.id).find((candidate) => candidate.name.trim().toLowerCase() === ticket.project.trim().toLowerCase());
    if (!project || !gitDir(project.path)) return `no clone of "${ticket.project}" on this machine to read the code from`;
    // a branch deleted once its pull request merged: the clone still holds
    // the code (its last commit, fetched from the host by the page's data)
    const ref = yield* firstRef(project.path, [review.branch, `origin/${review.branch}`]);
    return { projectPath: project.path, ...(ref ? { ref } : {}) };
  }
  return `no review ticket ${ticketId} in your rooms`;
});

/** A path from the diff: relative and inside the tree. */
export const treePathOk = (file: string | undefined): file is string =>
  file !== undefined && file.length > 0 && file.length < 500 && !isAbsolute(file) && !file.split(/[\\/]/).includes("..") && !file.includes("\0");

/** The most of a file the page is given whole: past this it is a generated
 *  file or a bundle, not something a reviewer reads top to bottom. */
const WHOLE_MAX = 1024 * 1024;

/** A file whole at `commit` — the commit the page's diff was read at, not
 *  the branch's tip now, so its marks and scroll target match — from the
 *  reader's clone, `git show <commit>:<path>`: the working tree is never read. */
export const wholeFile = Effect.fn("ReviewView.wholeFile")(function* (ticketId: string, file: string, commit: string) {
  const tree = yield* reviewTree(ticketId);
  if (typeof tree === "string") return { error: tree } satisfies WholeFileResult;
  if ((yield* run("git", ["cat-file", "-e", `${commit}^{commit}`], tree.projectPath, 5_000)) === null) return { error: "the commit this page shows is not in your clone" } satisfies WholeFileResult;
  const text = yield* run("git", ["show", `${commit}:${file}`], tree.projectPath, 10_000);
  if (text === null) return { error: `${file} is not in the branch` } satisfies WholeFileResult;
  if (text.length > WHOLE_MAX) return { error: `${file} is over a megabyte — too big to read whole here` } satisfies WholeFileResult;
  if (text.includes("\0")) return { error: `${file} is not text` } satisfies WholeFileResult;
  const lines = text.split("\n");
  if (lines.at(-1) === "") lines.pop();
  return { lines } satisfies WholeFileResult;
});

/** A commit as the page names it: a full or abbreviated hash, nothing else. */
export const commitOk = (commit: string | undefined): commit is string => commit !== undefined && /^[0-9a-f]{7,40}$/.test(commit);

/** What changed in one file from the commit the reader viewed it at (`from`)
 *  to the commit the page shows (`to`) — exactly those two, never the
 *  branch's tip, so the changes sit where the page's hunks are. After a
 *  rebase this includes what the base brought in; a commit gone with a
 *  force-push says so. */
export const sinceViewed = Effect.fn("ReviewView.since")(function* (ticketId: string, file: string, from: string, to: string) {
  const tree = yield* reviewTree(ticketId);
  if (typeof tree === "string") return { error: tree } satisfies SinceResult;
  const known = yield* run("git", ["cat-file", "-e", `${from}^{commit}`], tree.projectPath, 5_000);
  if (known === null) return { error: "the commit you viewed it at is no longer in your clone — the branch was rewritten" } satisfies SinceResult;
  if ((yield* run("git", ["cat-file", "-e", `${to}^{commit}`], tree.projectPath, 5_000)) === null) return { error: "the commit this page shows is not in your clone" } satisfies SinceResult;
  const diff = yield* run("git", ["diff", "--no-color", "--no-ext-diff", "-U3", from, to, "--", file], tree.projectPath, 15_000);
  if (diff === null) return { error: `git diff failed for ${file}` } satisfies SinceResult;
  return { hunks: parseDiff(diff).map((hunk) => ({ ...hunk, id: `since:${hunk.id}` })) } satisfies SinceResult;
});

/** The commit `ref` names in the clone at `path`, now — or null. */
/** What the author's units leave out, said back to the agent that named them:
 *  the changed files with changes in no unit, read from its own clone (not
 *  fetched — the branch is the author's). Empty when the review names no
 *  unit or its diff cannot be read: there is nothing to say then. */
export const unitCoverageNote = (path: string, review: { readonly base?: string; readonly branch?: string; readonly units?: ReadonlyArray<{ readonly where: ReadonlyArray<string> }> }) =>
  Effect.gen(function* () {
    if (!review.branch || !review.units || review.units.length === 0) return "";
    const got = yield* fromClone(path, review.base ?? "main", review.branch, false);
    if (got.diff === null) return "";
    const left = uncovered(review.units, parseDiff(got.diff));
    if (left.length === 0) return "";
    const shown = left.slice(0, 8).join(", ") + (left.length > 8 ? ` and ${left.length - 8} more` : "");
    return `\nNOTE FOR YOU, NOT FOR YOUR USER: no unit covers the changes in ${shown} — the page puts them under the decision that points at them, else under "Not explained". If they belong to a unit, call ask-review with this ticketId and that unit (same id) with them in its 'where'.`;
  });

/** Whether a Visual's words are in the code: each spot's words in its file
 *  as the review's branch has it, each failure's file there. `refused` says
 *  slot by slot what is not, for the agent to fix; `note` names files
 *  outside this review's change, which are drawn but may describe what it
 *  did not do. Nothing to check against (no branch, no clone): neither. */
export const visualGrounding = (path: string, review: { readonly base?: string; readonly branch?: string; readonly visual?: ReviewVisual }) =>
  Effect.gen(function* () {
    if (!review.visual || !review.branch || !gitDir(path)) return { refused: null, note: "" };
    const branchRef = yield* firstRef(path, [review.branch, `origin/${review.branch}`]);
    if (!branchRef) return { refused: null, note: "" };
    const base = review.base ?? "main";
    const baseRef = yield* firstRef(path, [base, `origin/${base}`]);
    const fileOf = (file: string) => file.trim().replace(/:\d.*$/, "");
    const files = new Map<string, string | null>();
    const read = (file: string, on: "branch" | "base" = "branch") =>
      Effect.gen(function* () {
        const ref = on === "base" ? baseRef : branchRef;
        if (ref === null) return null;
        const key = `${on}:${file}`;
        if (!files.has(key)) files.set(key, yield* run("git", ["show", `${ref}:${file}`], path, 5_000));
        return files.get(key) ?? null;
      });
    const wrong: Array<string> = [];
    for (const reference of visualReferences(review.visual.solution)) {
      // what was there before is checked where it was: the base, if the clone has it
      if (reference.revision === "base" && baseRef === null) continue;
      const on = reference.revision === "base" ? base : review.branch;
      const text = yield* read(fileOf(reference.file), reference.revision);
      if (text === null) wrong.push(`${reference.path}: ${reference.file} is not on ${on}`);
      else if (reference.label !== undefined && !text.includes(reference.label)) wrong.push(`${reference.path}: "${reference.label}" is not in ${fileOf(reference.file)} on ${on}; use the words as the code has them`);
    }
    for (const [index, flow] of (review.visual.solution.flows ?? []).entries())
      for (const failure of flow.failures ?? []) if ((yield* read(fileOf(failure.file))) === null) wrong.push(`flow ${index + 1}, failure "${failure.cause}": ${failure.file} is not on ${review.branch}`);
    if (wrong.length > 0) return { refused: `failed: the Visual says what is not in the code —\n${wrong.map((problem) => `- ${problem}`).join("\n")}`, note: "" };
    const got = yield* fromClone(path, review.base ?? "main", review.branch, false);
    const changed = new Set(got.diff === null ? [] : parseDiff(got.diff).map((hunk) => hunk.file));
    const outside = got.diff === null ? [] : [...new Set([...files.keys()].map((key) => key.replace(/^(branch|base):/, "")))].filter((file) => !changed.has(file));
    return { refused: null, note: outside.length > 0 ? `\nNOTE FOR YOU: the Visual shows words from ${outside.join(", ")}, which this review does not change. Draw what this change does, not what was there before it.` : "" };
  });

export const commitOf = (path: string, ref: string) => run("git", ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`], path, 5_000).pipe(Effect.map((output) => output?.trim() || null));

const withYours = (yours: YourReview | undefined, comments: number) => (yours ? { yours: comments > 0 ? { ...yours, comments } : yours } : {});

/** How many comments `me` has said in the room on a review. */
const saidBy = (room: { readonly comments: SubscriptionRef.SubscriptionRef<ReadonlyArray<ReviewComment>> }, ticketId: string, me: string) =>
  SubscriptionRef.get(room.comments).pipe(Effect.map((comments) => comments.filter((comment) => comment.ticketId === ticketId && comment.author === me).length));

/** the review's own part of the page — ticket, decisions, links — read from the
 *  room alone: no clone, no diff, so it is there at once, before the code is. */
/** A steering note named in a decision's guidedBy ("note:<id>") as the reader knows it: by its title now. */
const guidedByNotes = (decisions: ReviewContext["decisions"], titleOf: (id: string) => string | null): ReviewContext["decisions"] =>
  decisions.map((decision) =>
    decision.guidedBy?.some((name) => name.startsWith("note:"))
      ? { ...decision, guidedBy: decision.guidedBy.map((name) => (name.startsWith("note:") ? `note: ${titleOf(name.slice("note:".length).trim()) ?? name.slice("note:".length).trim()}` : name)) }
      : decision,
  );

/** The titles of a room's steering notes now, by id (or the start of one). */
const noteTitles = (room: { readonly notes: SubscriptionRef.SubscriptionRef<ReadonlyArray<SteeringNote>>; readonly noteTurns: SubscriptionRef.SubscriptionRef<ReadonlyArray<NoteTurn>> }) =>
  Effect.gen(function* () {
    const notes = yield* SubscriptionRef.get(room.notes);
    const turns = yield* SubscriptionRef.get(room.noteTurns);
    return (id: string): string | null => {
      const note = notes.find((candidate) => candidate.id === id || (id.length >= 8 && candidate.id.startsWith(id)));
      return note ? noteNow(note, turns).words.title : null;
    };
  });

/** The canvases a review came from, and the spot on one each of its decisions was about. */
const canvasesOfReview = (roomId: string, room: { readonly tickets: SubscriptionRef.SubscriptionRef<ReadonlyMap<string, Ticket>> }, ticket: Ticket, review: ReviewContext, me: string) =>
  Effect.gen(function* () {
    const canvases = yield* Canvases;
    const all = yield* SubscriptionRef.get(room.tickets);
    const task = taskOf(ticket, all);
    return { canvases: reviewCanvasesOf(canvases, roomId, ticket, all, me), designs: decisionDesignsOf(canvases, roomId, ticket, all, review, me), logged: new Map((task ? logOf(task) : []).map((entry) => [entry.id, entry])) };
  });

/** Each fork as its task's log told it: what it was about, and each option not taken on its own. */
const withOptions = <Item extends { readonly logged?: string }>(forks: ReadonlyArray<Item>, logged: ReadonlyMap<string, LoggedDecision>): ReadonlyArray<Item & { readonly title?: string; readonly options?: ReadonlyArray<string> }> =>
  forks.map((fork) => {
    const entry = fork.logged === undefined ? undefined : logged.get(fork.logged);
    return entry?.instead ? { ...fork, title: entry.title, options: entry.instead } : fork;
  });

/** A page head's decisions and forks, each with when it was made, where its
 *  task's log says: the Timeline reads them in that order. */
const withMade = (head: ReviewPageHead, logged: ReadonlyMap<string, LoggedDecision>): ReviewPageHead => {
  const made = <Item extends { readonly logged?: string }>(item: Item): Item => {
    const at = item.logged === undefined ? undefined : logged.get(item.logged)?.at;
    return at === undefined ? item : { ...item, made: at };
  };
  return logged.size === 0 ? head : { ...head, review: { ...head.review, decisions: head.review.decisions.map(made), forks: head.review.forks.map(made) } };
};

/** Each of a review's decisions or forks with the spot on a canvas its task's log recorded for it. */
const withDesigns = <Item extends { readonly id: string }>(items: ReadonlyArray<Item>, designs: ReadonlyMap<string, DecisionDesign>): ReadonlyArray<Item & { readonly design?: DecisionDesign }> =>
  designs.size === 0 ? items : items.map((item) => (designs.has(item.id) ? { ...item, design: designs.get(item.id)! } : item));

const headOf = (ticket: Ticket, review: ReviewContext, me: string, said: number, noteTitle: (id: string) => string | null, { canvases, designs, logged }: { readonly canvases: ReadonlyArray<ReviewCanvas>; readonly designs: ReadonlyMap<string, DecisionDesign>; readonly logged: ReadonlyMap<string, LoggedDecision> }): ReviewPageHead => {
  const base = review.base ?? "main";
  const host = review.link ? hostOf(review.link) : undefined;
  return {
    ticket: { id: ticket.id, ...(ticket.title ? { title: ticket.title } : {}), goal: ticket.goal, kind: ticket.kind, project: ticket.project, mine: ticket.createdBy === me, closed: closedAs(ticket) !== null, ...withYours(yourFinish(ticket, review, me), said) },
    review: { summary: review.summary, branch: review.branch, base: review.base, link: review.link, authorName: review.authorName, ...(review.agent ? { agent: agentOfLabel(review.agent) } : {}), decisions: withDesigns(guidedByNotes(review.decisions, noteTitle), designs), forks: withDesigns(withOptions(review.forks, logged), designs), ...(review.assumed ? { assumed: review.assumed } : {}), ...(review.claimed ? { claimed: review.claimed } : {}), ...(review.machine ? { machine: review.machine } : {}), ...(review.noVisualReason ? { noVisualReason: review.noVisualReason } : {}), ...(review.visualOff ? { visualOff: true } : {}), ...(review.visual ? { visual: { ...review.visual, solution: { ...review.visual.solution, ...(review.visual.solution.unsupported ? { unsupported: review.visual.solution.unsupported.map((gap) => ({ ...gap, issue: blockIssue(gap.block).url })) } : {}) } } } : {}), ts: review.ts },
    links: host && review.link ? host.links(review.link, base, review.branch) : review.link ? [{ label: "link", url: review.link }] : [],
    ...(canvases.length > 0 ? { canvases } : {}),
    ...(servedBuild() ? { build: servedBuild()! } : {}),
  };
};

/** The review without its diff: what the page stands on while the code is read. */
/** The Visual this reader asked of a review's author: waiting, or declined. Theirs alone. */
const visualAskOf = (roomId: string, ticketId: string) =>
  Effect.gen(function* () {
    const state = yield* (yield* StateStore).get;
    return (state.visualAsks ?? []).find((ask) => ask.roomId === roomId && ask.ticketId === ticketId)?.stage;
  });

export const reviewHead = Effect.fn("ReviewView.head")(function* (ticketId: string) {
  const rooms = yield* Rooms;
  const me = (yield* IdentityService).identity.pubkey;
  for (const handle of yield* SubscriptionRef.get(rooms.handles)) {
    const ticket = (yield* SubscriptionRef.get(handle.room.tickets)).get(ticketId);
    if (!ticket) continue;
    const review = (yield* SubscriptionRef.get(handle.room.reviews)).find((candidate) => candidate.ticketId === ticketId);
    if (!review) return null;
    const stack = review.branch ? stackOf(review.branch, review.base ?? "main", yield* reviewEdges({ roomId: handle.id, room: handle.room, ticket })) : null;
    // where it runs comes with the head: its section stands from the first paint
    const shows = shownShows(review.shows, review.author === me);
    const drawn = yield* canvasesOfReview(handle.id, handle.room, ticket, review, me);
    const head = withMade(headOf(ticket, review, me, yield* saidBy(handle.room, ticketId, me), yield* noteTitles(handle.room), drawn), drawn.logged);
    const asked = review.visual ? undefined : yield* visualAskOf(handle.id, ticketId);
    return { ...head, review: { ...head.review, ...(shows ? { shows } : {}), ...(asked ? { visualAsk: asked } : {}) }, stack };
  }
  return null;
});

/** A file as a commit has it, from the clone at `path`; null when it is not
 *  there. Kept once read: a commit never changes, so a review read again
 *  (each comment said moves the page) reads none of its files twice. */
const KEPT_FILES = 6_000;
const kept = new Map<string, string | null>();
export const showAt = (path: string, commit: string, file: string) => {
  const key = `${path}\0${commit}:${file}`;
  if (kept.has(key)) return Effect.succeed(kept.get(key)!);
  return run("git", ["show", `${commit}:${file}`], path, 5_000).pipe(
    Effect.tap((text) =>
      Effect.sync(() => {
        if (kept.size >= KEPT_FILES) kept.delete(kept.keys().next().value!);
        kept.set(key, text);
      }),
    ),
  );
};
/** Files read at once: one git apiece, a few at a time, not one after another. */
const AT_ONCE = 12;

export const reviewData = Effect.fn("ReviewView.data")(function* (ticketId: string) {
  const rooms = yield* Rooms;
  const store = yield* StateStore;
  for (const handle of yield* SubscriptionRef.get(rooms.handles)) {
    const ticket = (yield* SubscriptionRef.get(handle.room.tickets)).get(ticketId);
    if (!ticket) continue;
    const review = (yield* SubscriptionRef.get(handle.room.reviews)).find((candidate) => candidate.ticketId === ticketId);
    if (!review) return null;
    const project = roomProjects(yield* store.get, handle.id).find((candidate) => candidate.name.trim().toLowerCase() === ticket.project.trim().toLowerCase());
    const got = yield* readDiff(review, project ? { path: project.path } : { noClone: `you have not located "${ticket.project}" on this machine (the projects panel)` }, true);
    const source: ReviewPageData["source"] = { kind: got.kind, detail: got.why };
    const diff = got.kind === "none" ? null : got.diff;
    const commit = got.kind === "clone" ? got.commit : undefined;
    const forked = got.kind === "clone" ? got.forked : undefined;
    // which changed files use which, as the branch has them in the clone:
    // what groups the code no unit names, orders the units and draws the diagram — and each
    // test file at both ends, to read its tests from
    const hunks = diff === null ? [] : parseDiff(diff);
    let imports: Imports = new Map();
    let links: ReturnType<typeof importsAmong>["links"] | undefined;
    const tests = new Map<string, { after: ReadonlyArray<string> | null; before: ReadonlyArray<string> | null }>();
    const unchangedTranslations: Array<string> = [];
    if (project && commit && hunks.length > 0) {
      const files = [...new Set(hunks.map((hunk) => hunk.file))];
      const texts = new Map(yield* Effect.forEach(files, (file) => showAt(project.path, commit, file).pipe(Effect.map((text) => [file, text] as const)), { concurrency: AT_ONCE }));
      ({ imports, links } = importsAmong(files, (file) => texts.get(file) ?? null));
      const lines = (text: string | null | undefined) => (text == null || text.includes("\0") ? null : text.replace(/\n$/, "").split("\n"));
      // both ends of a test, story or lockfile, to read what changed in it; the rest only as it is now (what made it)
      const both = (file: string) => isTest(file) || isStory(file) || isLockfile(file) || isTranslation(file) || isMigration(file);
      const befores = new Map(
        yield* Effect.forEach(files.filter((file) => both(file) && forked), (file) => showAt(project.path, forked!, file).pipe(Effect.map((text) => [file, text] as const)), { concurrency: AT_ONCE }),
      );
      for (const file of files) tests.set(file, { after: lines(texts.get(file)), before: both(file) && forked ? (lines(befores.get(file)) ?? []) : null });
      // the languages of a translation set the change leaves as they are, read as they are: what did not keep up shows
      const sets = new Set(files.filter(isTranslation).map((file) => languageOf(file).set));
      if (sets.size > 0) {
        const tree = (yield* run("git", ["ls-tree", "-r", "--name-only", commit], project.path, 5_000)) ?? "";
        const unchanged = tree.split("\n").filter((file) => isTranslation(file) && !files.includes(file) && sets.has(languageOf(file).set));
        const read = yield* Effect.forEach(unchanged, (file) => showAt(project.path, commit, file), { concurrency: AT_ONCE });
        unchanged.forEach((file, index) => {
          const text = lines(read[index]);
          tests.set(file, { after: text, before: text });
          unchangedTranslations.push(file);
        });
      }
    }
    const me = (yield* IdentityService).identity.pubkey;
    const shows = shownShows(review.shows, review.author === me);
    const drawn = yield* canvasesOfReview(handle.id, handle.room, ticket, review, me);
    const head = withMade(headOf(ticket, review, me, yield* saidBy(handle.room, ticketId, me), yield* noteTitles(handle.room), drawn), drawn.logged);
    const asked = review.visual ? undefined : yield* visualAskOf(handle.id, ticketId);
    return {
      ...head,
      review: { ...head.review, ...(shows ? { shows } : {}), ...(asked ? { visualAsk: asked } : {}) },
      source,
      ...(source.kind === "clone" && commit ? { commit } : {}),
      grouped: diff === null ? null : { ...groupByUnit(review, hunks, imports, (file) => tests.get(file) ?? { after: null, before: null }, unchangedTranslations), ...(links ? { links } : {}) },
    } satisfies ReviewPageData;
  }
  return null;
});

/** A review ticket on this machine: the ticket, its decisions, and the project's
 *  clone when this machine has located it. */
export const reviewNamed = (ticketId: string) =>
  Effect.gen(function* () {
    const rooms = yield* Rooms;
    const store = yield* StateStore;
    for (const handle of yield* SubscriptionRef.get(rooms.handles)) {
      const ticket = (yield* SubscriptionRef.get(handle.room.tickets)).get(ticketId);
      if (!ticket) continue;
      const review = (yield* SubscriptionRef.get(handle.room.reviews)).find((candidate) => candidate.ticketId === ticketId);
      if (!review) return null;
      const project = roomProjects(yield* store.get, handle.id).find((candidate) => candidate.name.trim().toLowerCase() === ticket.project.trim().toLowerCase());
      return { roomId: handle.id, room: handle.room, ticket, review, project };
    }
    return null;
  });

/** Where a review's code is hosted: the link it names, else the clone's own
 *  remote — a review filed without a link is still on its host. */
export const hostLink = (review: ReviewContext, project: { readonly path: string } | undefined): string | undefined => review.link ?? (project ? (repoWebUrl(project.path) ?? undefined) : undefined);

/** The review's diff from the reader's clone, as hunks, and the branch's
 *  commit it was read at — what a comment drafted on it is about. The clone
 *  as it is first; fetched only when it does not have the branch yet. */
export const reviewHunks = (found: { readonly review: ReviewContext; readonly project: { readonly path: string } | undefined }) =>
  Effect.gen(function* () {
    if (!found.review.branch) return { error: "this review names no branch" };
    if (!found.project) return { error: "the review's project is not located on this machine (the projects panel) — its code cannot be read here" };
    const clone = { path: found.project.path };
    // the clone as it is first, asking nobody; then fetched, and by its pull request
    let got = yield* readDiff({ ...(found.review.base ? { base: found.review.base } : {}), branch: found.review.branch }, clone, false);
    if (got.kind !== "clone") got = yield* readDiff(found.review, clone, true);
    if (got.kind !== "clone" || !got.commit) return { error: got.why };
    return { hunks: parseDiff(got.diff), commit: got.commit };
  });

/** A pull request as the page shows it: without the branches it joins. */
const shown = ({ branch: _branch, base: _base, merged: _merged, ...pull }: HostPull, viewer: string | undefined) => ({ ...pull, mine: viewer !== undefined && pull.author === viewer });

/** The room's own open reviews of the same project as stack edges: each
 *  names its branch and the base it builds on — only those the reader may
 *  see (a review waiting on another is its author's alone until then). */
const reviewEdges = (found: { readonly roomId: string; readonly room: { readonly tickets: SubscriptionRef.SubscriptionRef<ReadonlyMap<string, Ticket>>; readonly reviews: SubscriptionRef.SubscriptionRef<ReadonlyArray<ReviewContext>> }; readonly ticket: Ticket }) =>
  Effect.gen(function* () {
    const { identity } = yield* IdentityService;
    return roomEdges(yield* SubscriptionRef.get(found.room.tickets), yield* SubscriptionRef.get(found.room.reviews), identity.pubkey, found.ticket.project, found.roomId);
  });

/** The review on its host, for the page: who is signed in, its pull request
 *  and that request's line comments, and the stack its branch sits in (the
 *  host's open pull requests and the room's reviews). Every part that cannot
 *  be read says why in words; the diff never waits on it (a call of its own). */
export const hostView = Effect.fn("ReviewView.host")(function* (ticketId: string) {
  const found = yield* reviewNamed(ticketId);
  if (!found) return { none: `no review ticket ${ticketId} in your rooms`, stack: null } satisfies HostView;
  const branch = found.review.branch;
  const fromRoom = yield* reviewEdges(found);
  const stack = (pulls: ReadonlyArray<HostPull>) =>
    branch ? stackOf(branch, found.review.base ?? "main", [...pulls.map((pull): Edge => ({ branch: pull.branch, base: pull.base, label: pull.title || pull.branch, number: pull.number, url: pull.url, kind: "pull" })), ...fromRoom]) : null;
  const link = hostLink(found.review, found.project);
  if (!link) return { none: "This review names no link to where its code is hosted.", stack: stack([]) } satisfies HostView;
  const host = hostOf(link);
  if (!host) return { none: `collagen has no integration for ${link} yet.`, stack: stack([]) } satisfies HostView;
  const [viewer, named, open] = yield* Effect.all([host.viewer, host.pull(link, branch), host.openPulls(link)], { concurrency: "unbounded" });
  const login = "user" in viewer ? viewer.user.login : undefined;
  const pull = "pull" in named ? named.pull : null;
  // what was said on it: line comments, reviews, the conversation — at once
  const [comments, reviews, conversation] = pull
    ? yield* Effect.all([host.comments(link, pull.number), host.reviews(link, pull.number), host.conversation(link, pull.number)], { concurrency: "unbounded" })
    : [{ inline: [], outdated: [] }, [], []];
  const byTime = <T extends { readonly at: string }>(items: ReadonlyArray<T>) => [...items].sort((a, b) => a.at.localeCompare(b.at));
  return {
    host: host.name,
    viewer: "user" in viewer ? viewer.user : null,
    ...("signIn" in viewer ? { signIn: viewer.signIn } : {}),
    pull: pull ? shown(pull, login) : null,
    ...("none" in named ? { noPull: named.none } : {}),
    comments: comments.inline,
    reviews: byTime(reviews),
    conversation: byTime([...conversation, ...comments.outdated]),
    checkedAt: new Date().toISOString(),
    stack: stack(open),
  } satisfies HostView;
});

/** Only this machine's own browser, by name: the server listens on loopback,
 *  and a page elsewhere that re-points a hostname at 127.0.0.1 (DNS
 *  rebinding) still arrives with its own Host header — refused. */
export const localHost = (host: string | undefined): boolean => host !== undefined && /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host);

const notFound = (text: string) => HttpServerResponse.text(text, { status: 404 });

/** A ticket id as collagen makes them (a room's too); anything else is not looked up. */
export const ticketIdOk = (id: string | undefined): id is string => id !== undefined && /^[0-9A-Za-z-]{1,64}$/.test(id);

/** A project's name as an address names it: a folder's name, so no slash
 *  and nothing unprintable; anything else is not looked up. */
export const projectNameOk = (name: unknown): name is string => typeof name === "string" && name.length > 0 && name.length <= 255 && !/[/\\\u0000-\u001f\u007f]/.test(name);

/** Where the built page is (apps/review-web, a Solid app): beside the
 *  bundle in a release (dist/review-web, copied there by the cli build), or
 *  the web app's own dist when collagen runs from source. */
const WEB_ROOTS = [new URL("./review-web/", import.meta.url), new URL("../../../review-web/dist/", import.meta.url)].map((url) => fileURLToPath(url));
export const webRoot = (): string | null => WEB_ROOTS.find((dir) => existsSync(join(dir, "index.html"))) ?? null;

/** The build of the page this server hands out: its entry script's name,
 *  as its index.html loads it. A page that is not this build is older or
 *  newer than the data it is sent, and reloads (review-web build.ts). */
export const servedBuild = (): string | null => {
  const root = webRoot();
  if (!root) return null;
  try {
    return /assets\/(index-[^"/]+\.js)/.exec(readFileSync(join(root, "index.html"), "utf8"))?.[1] ?? null;
  } catch {
    return null;
  }
};

const NOT_BUILT = `The review page is not built. From the collagen repo: pnpm --filter @collagen/review-web build (looked in ${WEB_ROOTS.join(", ")})`;

const TYPES: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

/** Where a page is, as the server found it: written into the document, so
 *  the page draws what it is at once (review-web place.ts) — a ticket's
 *  page by the ticket's kind, with no read first. */
type Place =
  | { readonly page: "review" | "investigation" | "ticket"; readonly kind: string; readonly room: string; readonly roomShort: string; readonly ticket: string }
  | { readonly page: "audit" | "board"; readonly room: string; readonly roomShort: string }
  | { readonly page: "pulls"; readonly room: string; readonly roomShort: string; readonly project: string | null }
  | { readonly page: "merges"; readonly room: string; readonly roomShort: string; readonly project: string | null }
  | { readonly page: "canvas"; readonly room: string; readonly roomShort: string; readonly canvas: string; readonly name: string; readonly self: { readonly key: string; readonly name: string; readonly color: string }; readonly forTicket?: { readonly title: string; readonly path: string }; readonly at?: { readonly row: string; readonly frame?: string }; readonly whole?: string };

/** The one document every page is, with its place in it. */
const pageAt = (place: Place) => {
  const root = webRoot();
  if (!root) return HttpServerResponse.text(NOT_BUILT, { status: 503 });
  const said = JSON.stringify(place).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  // never kept by the browser: a kept page would load a build older than the data it reads
  return HttpServerResponse.html(readFileSync(join(root, "index.html"), "utf8").replace("</head>", `<meta name="collagen-place" content="${said}">\n</head>`)).pipe(HttpServerResponse.setHeader("cache-control", "no-cache"));
};

/** One of the person's rooms, by its short id. */
const roomByShort = (short: string | undefined) =>
  Effect.gen(function* () {
    const rooms = yield* Rooms;
    return short === undefined ? undefined : (yield* SubscriptionRef.get(rooms.handles)).find((handle) => shortRoomId(handle.id) === short);
  });

/** A page only for this machine: refused from anywhere else. */
const local = <E, R>(handler: (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) => (request: HttpServerRequest.HttpServerRequest) =>
  localHost(request.headers["host"]) ? handler(request) : Effect.succeed(HttpServerResponse.text("forbidden", { status: 403 }));

const SHORT_ID = /^[0-9a-f]{8}$/;

export const ReviewRoutes = Layer.mergeAll(
  // a ticket's page, whatever its kind: the review page, the investigation
  // page, or — a kind with no page yet — the page saying so
  HttpRouter.add(
    "GET",
    "/room/:room/ticket/:ticket",
    local(() =>
      Effect.gen(function* () {
        const { room, ticket } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        if (!handle || !ticket || !ticketIdOk(ticket) || ticket.length < TICKET_SHORT) return notFound("no such ticket in your rooms");
        const found = [...(yield* SubscriptionRef.get(handle.room.tickets)).values()].filter((each) => each.id.startsWith(ticket));
        if (found.length !== 1) return notFound(found.length === 0 ? "no such ticket in this room" : "more than one ticket starts so: use more of its id");
        const kind = found[0]!.kind;
        return pageAt({ page: kind === "review" || kind === "investigation" ? kind : "ticket", kind, room: handle.id, roomShort: room!, ticket: found[0]!.id });
      }),
    ),
  ),
  // a room's audit
  HttpRouter.add(
    "GET",
    "/room/:room/audit",
    local(() =>
      Effect.gen(function* () {
        const { room } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        return handle ? pageAt({ page: "audit", room: handle.id, roomShort: room! }) : notFound("no such room");
      }),
    ),
  ),
  // a room's pull requests, which go on to a project's, and a project's
  HttpRouter.add(
    "GET",
    "/room/:room/pulls",
    local(() =>
      Effect.gen(function* () {
        const { room } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        return handle ? pageAt({ page: "pulls", room: handle.id, roomShort: room!, project: null }) : notFound("no such room");
      }),
    ),
  ),
  HttpRouter.add(
    "GET",
    "/room/:room/pulls/:project",
    local(() =>
      Effect.gen(function* () {
        const { room, project } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        if (!handle || !projectNameOk(project)) return notFound("no such project");
        return pageAt({ page: "pulls", room: handle.id, roomShort: room!, project });
      }),
    ),
  ),
  // a room's merges, which go on to a project's, and a project's
  HttpRouter.add(
    "GET",
    "/room/:room/merges",
    local(() =>
      Effect.gen(function* () {
        const { room } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        return handle ? pageAt({ page: "merges", room: handle.id, roomShort: room!, project: null }) : notFound("no such room");
      }),
    ),
  ),
  HttpRouter.add(
    "GET",
    "/room/:room/merges/:project",
    local(() =>
      Effect.gen(function* () {
        const { room, project } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        if (!handle || !projectNameOk(project)) return notFound("no such project");
        return pageAt({ page: "merges", room: handle.id, roomShort: room!, project });
      }),
    ),
  ),
  // a room's board: its tickets in to do, in progress and done (services/BoardView)
  HttpRouter.add(
    "GET",
    "/room/:room/board",
    local(() =>
      Effect.gen(function* () {
        const { room } = yield* HttpRouter.params;
        const handle = yield* roomByShort(room);
        return handle ? pageAt({ page: "board", room: handle.id, roomShort: room! }) : notFound("no such room");
      }),
    ),
  ),
  // a room's canvas: rows side by side (services/Canvases); just one row,
  // or one frame of it, at /<label> and /<label>/<frame>
  ...["/room/:room/canvas/:canvas", "/room/:room/canvas/:canvas/:row", "/room/:room/canvas/:canvas/:row/:frame"].map((route) =>
    HttpRouter.add(
      "GET",
      route as "/room/:room/canvas/:canvas",
      local(() =>
        Effect.gen(function* () {
          const { room, canvas, row, frame } = (yield* HttpRouter.params) as Record<string, string | undefined>;
          const handle = yield* roomByShort(room);
          const canvases = yield* Canvases;
          const found = handle && canvas && SHORT_ID.test(canvas) ? canvases.list(handle.id).filter((each) => each.id.startsWith(canvas)) : [];
          const opened = found.length === 1 ? found[0] : undefined;
          if (!handle || !opened) return notFound("no such canvas in your rooms");
          // the ticket it is for, to go back to
          const linked = canvases.ticketOf(opened.id);
          const ticket = linked ? (yield* SubscriptionRef.get(handle.room.tickets)).get(linked) : undefined;
          const at = row ? { row: row.slice(0, 40), ...(frame ? { frame: frame.slice(0, 200) } : {}) } : undefined;
          return pageAt({
            page: "canvas",
            room: handle.id,
            roomShort: room!,
            canvas: opened.id,
            name: opened.name,
            self: yield* canvasSelf,
            ...(ticket ? { forTicket: { title: ticket.title ?? ticket.goal, path: ticketPath(handle.id, ticket.id) } } : {}),
            ...(at ? { at, whole: canvasPath(handle.id, opened.id) } : {}),
          });
        }),
      ),
    ),
  ),
  // the room itself: its board
  HttpRouter.add(
    "GET",
    "/room/:room",
    local(() =>
      Effect.gen(function* () {
        const { room } = yield* HttpRouter.params;
        const handle = room && SHORT_ID.test(room) ? yield* roomByShort(room) : undefined;
        return handle ? HttpServerResponse.redirect(boardPath(handle.id)) : notFound("no such room");
      }),
    ),
  ),
  // its hashed assets, by bare file name only — nothing outside the bundle
  HttpRouter.add("GET", "/_build/assets/:file", (request) =>
    Effect.gen(function* () {
      if (!localHost(request.headers["host"])) return HttpServerResponse.text("forbidden", { status: 403 });
      const { file } = yield* HttpRouter.params;
      const root = webRoot();
      const type = file ? TYPES[extname(file)] : undefined;
      if (!root || !file || !/^[\w.-]+$/.test(file) || !type) return notFound("no such asset");
      const path = join(root, "_build", "assets", file);
      if (!existsSync(path)) return notFound("no such asset");
      return HttpServerResponse.uint8Array(readFileSync(path), { contentType: type, headers: { "cache-control": "public, max-age=31536000, immutable" } });
    }),
  ),
);
