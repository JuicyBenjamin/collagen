import { createEffect, createMemo, createSignal, Errored, For, isPending, Loading, Show } from "solid-js";
import { ago } from "./when";
import { Corner } from "./components/Corner";
import { KindIcon } from "./components/KindIcon";
import { Palette } from "./components/Icons";
import { place, pullsHref, ticketHref } from "./place";
import { mergeProjects, pullRequests } from "./api";
import { pullsShown, stackState, type PullFilter } from "./pullsShown";
import type { OpenPull, PullRequests, PullStack, PullState, PullTicket } from "./data";

// A project's pull requests page: what is open on one of a room's projects,
// as the TUI's pull requests tab has it. A stack (pull requests built on each
// other) is one card, drawn as a deck, and opens to its parts; under each
// title, the collagen tickets it came from, in order, each a link to its
// page. A pull request collagen never saw has no such line. One read, from
// one moment; read again when the reader asks. A room's address,
// /room/<room>/pulls, goes on to its first project's.

/** A room's pull requests, or one project's — the page's arguments; null on any other page. */
export const pullsPlace: { readonly room: string; readonly project: string | null } | null = place?.page === "pulls" ? { room: place.room, project: place.project } : null;

// the clock for "3 h ago", moved twice a minute
const [now, setNow] = createSignal(Date.now());
setInterval(() => setNow(Date.now()), 30_000);

const STATE_WORD: Readonly<Record<PullState, string>> = {
  approved: "Approved",
  "changes requested": "Changes requested",
  "checks failing": "Checks failing",
  review: "Review",
  draft: "Draft",
  waiting: "Waiting",
};

const STATE_TONE: Readonly<Record<PullState, string>> = {
  approved: "text-success",
  "changes requested": "text-warning",
  "checks failing": "text-error",
  review: "",
  draft: "",
  waiting: "",
};

async function load(roomId: string, project: string, fresh: boolean): Promise<PullRequests> {
  const data = await pullRequests(roomId, project, fresh);
  if (!data) throw new Error("This room is not open here.");
  return data;
}

const failed = (error: () => unknown) => <p class="failed">{error() instanceof Error ? (error() as Error).message : String(error())}</p>;

/** A room's pull requests address: on to the reader's first project. */
export function PullsRoom(props: { roomId: string }) {
  const data = createMemo(async () => {
    const read = await mergeProjects(props.roomId);
    if (!read) throw new Error("This room is not open here.");
    return read;
  });
  createEffect(
    () => data(),
    (read) => {
      const first = read.projects[0];
      if (first !== undefined) location.replace(pullsHref(first));
    },
  );
  return (
    <Errored fallback={failed}>
      <Loading fallback={<p class="page-loading">Loading the pull requests…</p>}>
        <Show when={data().projects.length === 0}>
          <main class="merges-page">
            <header>
              <h1>Pull requests</h1>
              <Corner />
              <p class="meta">{data().room}</p>
            </header>
            <p class="merges-none">No projects here</p>
          </main>
        </Show>
      </Loading>
    </Errored>
  );
}

export function PullsApp(props: { roomId: string; project: string }) {
  const [refreshes, setRefreshes] = createSignal(0);
  let read = 0;
  // the host is asked when the page opens, then again on a refresh
  const data = createMemo(() => {
    const asked = refreshes();
    const fresh = asked === 0 || asked !== read;
    read = asked;
    return load(props.roomId, props.project, fresh);
  });
  const reading = () => {
    try {
      return isPending(() => data());
    } catch {
      return true;
    }
  };
  return (
    <Errored fallback={failed}>
      <Loading fallback={<p class="page-loading">Loading the pull requests…</p>}>
        <Page data={data()} refreshing={refreshes() > 0 && reading()} refresh={() => setRefreshes((count) => count + 1)} />
      </Loading>
    </Errored>
  );
}

function Page(props: { data: PullRequests; refreshing: boolean; refresh: () => void }) {
  const [filter, setFilter] = createSignal<PullFilter>("all");
  const [drafts, setDrafts] = createSignal(false);
  const stacks = () => ("stacks" in props.data.pulls ? props.data.pulls.stacks : []);
  const count = (which: PullFilter) => pullsShown(stacks(), which, drafts()).stacks.length;
  const shown = () => pullsShown(stacks(), filter(), drafts());
  createEffect(
    () => [props.data.pulls.project, props.data.room] as const,
    ([project, room]) => {
      document.title = `Pull requests — ${project} · ${room}`;
    },
  );
  return (
    <main class="merges-page pulls-page">
      <header>
        <h1>Pull requests</h1>
        <Corner />
        <p class="meta">
          {props.data.room}
          {"none" in props.data.pulls ? ` · ${props.data.pulls.none}` : ` · ${stacks().reduce((sum, stack) => sum + stack.pulls.length, 0)} open`}
          {" · "}
          <button type="button" class="btn btn-xs" disabled={props.refreshing} onClick={() => props.refresh()}>
            {props.refreshing ? "refreshing…" : "refresh"}
          </button>
        </p>
      </header>
      <nav class="merges-projects" aria-label="Projects">
        <For each={props.data.projects}>
          {(project) => (
            <a href={pullsHref(project)} class={{ on: project === props.data.pulls.project }} aria-current={project === props.data.pulls.project ? "page" : undefined}>
              {project}
            </a>
          )}
        </For>
      </nav>
      <Show when={"stacks" in props.data.pulls}>
        <div role="group" aria-label="Show" class="pulls-filter">
          <For each={[["all", "All"], ["asked", "Review requested"], ["mine", "Mine"]] as const}>
            {([which, label]) => (
              <button type="button" class={{ "btn btn-sm": true, "btn-ghost": filter() !== which, "btn-active": filter() === which }} aria-pressed={filter() === which ? "true" : "false"} onClick={() => setFilter(which)}>
                {label}
                <span class="pulls-count">{count(which)}</span>
              </button>
            )}
          </For>
        </div>
        <Show when={shown().stacks.length > 0} fallback={<p class="merges-none">None open</p>}>
          <ul class="pulls-list">
            <For each={shown().stacks}>{(stack) => <Stack stack={stack} />}</For>
          </ul>
        </Show>
        <Show when={shown().hidden > 0 || drafts()}>
          <p class="pulls-drafts">
            {drafts() ? "Drafts shown" : `${shown().hidden} ${shown().hidden === 1 ? "draft" : "drafts"} hidden`}
            <button type="button" class="btn btn-link btn-xs" onClick={() => setDrafts(!drafts())}>
              {drafts() ? "Hide" : "Show"}
            </button>
          </p>
        </Show>
      </Show>
    </main>
  );
}

/** Who opened it, as the page says it. */
const who = (pull: OpenPull) => (pull.mine ? "You" : pull.author);

/** A stack's card: its bottom part's title, the stack's size, who and when,
 *  the collagen tickets it came from — then what it waits on, and how many
 *  of its parts are approved. A stack opens to its parts. */
function Stack(props: { stack: PullStack }) {
  const [open, setOpen] = createSignal(false);
  const bottom = () => props.stack.pulls[0]!;
  const size = () => props.stack.pulls.length;
  const state = () => stackState(props.stack);
  const approved = () => props.stack.pulls.filter((pull) => pull.state === "approved").length;
  const latest = () => props.stack.pulls.reduce((last, pull) => (pull.updated > last ? pull.updated : last), "");
  return (
    <li class={{ "pulls-stack": true, deck: size() > 1 && !open(), "deck-3": size() > 2 && !open(), open: open() }}>
      <div class="card card-border pulls-card">
        <div class="card-body pulls-card-body">
          <span class="pulls-initial" aria-hidden="true">
            {who(bottom()).slice(0, 1).toUpperCase()}
          </span>
          <div class="pulls-main">
            <p class="pulls-title">
              <Show
                when={size() > 1}
                fallback={
                  <a href={bottom().url} target="_blank" rel="noreferrer">
                    {bottom().title}
                  </a>
                }
              >
                <button type="button" class="pulls-fold" aria-expanded={open() ? "true" : "false"} onClick={() => setOpen(!open())}>
                  {bottom().title}
                </button>
                <span class="badge badge-ghost badge-sm pulls-size" title={`${size()} pull requests`}>
                  <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                    <path d="M2 6l6-3 6 3-6 3zM2 10l6 3 6-3" />
                  </svg>
                  {size()}
                </span>
              </Show>
            </p>
            <p class="pulls-meta">
              {who(bottom())}
              {size() === 1 ? ` · #${bottom().number}` : ""} · <time datetime={latest()}>{ago(Date.parse(latest()), now())}</time>
            </p>
            <Show when={props.stack.chain.length > 0 || (size() === 1 && bottom().reviews.length > 0) || props.stack.canvas}>
              <Chain tickets={size() === 1 ? [...props.stack.chain, ...bottom().reviews] : props.stack.chain} canvas={props.stack.canvas} />
            </Show>
          </div>
          <div class="pulls-end">
            <Show when={!open()}>
              <State state={state()} url={(props.stack.pulls.find((pull) => pull.state === "review") ?? bottom()).url} />
              <Show when={size() > 1}>
                <span class="pulls-sub">
                  {approved()} of {size()} approved
                </span>
              </Show>
            </Show>
          </div>
        </div>
        <Show when={open()}>
          <ol class="pulls-parts">
            <For each={props.stack.pulls}>{(pull) => <Part pull={pull} />}</For>
          </ol>
        </Show>
      </div>
    </li>
  );
}

/** What a pull request waits on: a Review button when it is the reader's to
 *  review, else the word, in the colour it already says. */
function State(props: { state: PullState; url: string }) {
  return (
    <Show when={props.state === "review"} fallback={<span class={["pulls-state", STATE_TONE[props.state]]}>{STATE_WORD[props.state]}</span>}>
      <a class="btn btn-primary btn-sm" href={props.url} target="_blank" rel="noreferrer">
        Review
      </a>
    </Show>
  );
}

/** The collagen tickets a pull request came from, in order, each its kind's
 *  icon and its name, linked to its page; its design last, when it has one. */
function Chain(props: { tickets: ReadonlyArray<PullTicket>; canvas: string | undefined }) {
  return (
    <p class="pulls-chain">
      <For each={props.tickets}>
        {(ticket, index) => (
          <>
            <Show when={index() > 0}>
              <span class="pulls-to" aria-hidden="true">
                →
              </span>
            </Show>
            <a class={["badge badge-ghost badge-sm pulls-ticket", `lineage-item ${ticket.kind}`, { closed: ticket.closed }]} href={ticketHref(ticket.id)}>
              <KindIcon kind={ticket.kind} />
              {ticket.name}
            </a>
          </>
        )}
      </For>
      <Show when={props.canvas}>
        {(href) => (
          <a class="pulls-design" href={href()} aria-label="Canvas" title="Canvas">
            <Palette size={14} />
          </a>
        )}
      </Show>
    </p>
  );
}

/** One part of an opened stack: its title and number, its review ticket,
 *  and what it waits on — each in a column of its own, so they line up. */
function Part(props: { pull: OpenPull }) {
  return (
    <li class="pulls-part">
      <a class="pulls-part-title" href={props.pull.url} target="_blank" rel="noreferrer">
        {props.pull.title}
        <span class="pulls-num">#{props.pull.number}</span>
      </a>
      <span class="pulls-part-review">
        <For each={props.pull.reviews.slice(0, 1)}>
          {(ticket) => (
            <a class={["badge badge-ghost badge-sm pulls-ticket", `lineage-item ${ticket.kind}`]} href={ticketHref(ticket.id)}>
              <KindIcon kind={ticket.kind} />
              {ticket.name}
            </a>
          )}
        </For>
      </span>
      <span class="pulls-part-state">
        <State state={props.pull.state} url={props.pull.url} />
      </span>
    </li>
  );
}
