import { For, Show } from "solid-js";
import { NO_TITLE, type CommentSpot } from "~/data";
import { assumedNow } from "~/assumedNow";
import { hostNow } from "~/hostNow";
import { Fold } from "~/components/Fold";
import { DecisionText } from "../../../../../DecisionText";
import { Fork } from "../../../../../Fork";
import type { Point as PointData } from "../../points";
import { Branch } from "./components/Branch";
import { Composer } from "./components/Composer";

/** One point down the line: its summary — a decision's title and what was
 *  done, a fork in the road's title and its roads — how it came to be on a
 *  click, the roads readers said were better branching off it, and on a
 *  fork in the road, the reader's own, where the code has a place for it. */
export function Point(props: { point: PointData; spot: CommentSpot | null; first: boolean; last: boolean }) {
  // the readers' forks off it: said, then pending in the reader's review, then their AI's drafts
  const forks = () => {
    const off = hostNow.forksOf(props.point.id);
    return [
      ...off.said.map((comment) => ({ comment, by: comment.author.login, state: "said" as const })),
      ...off.pending.map((comment) => ({ comment, by: "You", state: "pending" as const })),
      ...off.drafts.map((comment) => ({ comment, by: "Your AI", state: "draft" as const })),
    ];
  };
  // drawn: a fork placed after this is an arrival, and grows in (a tab out of sight draws no frames)
  let drawn = false;
  requestAnimationFrame(() => (drawn = true));
  setTimeout(() => (drawn = true), 200);
  const wrong = () => (props.point.kind === "decision" ? props.point.decision.verdict : props.point.fork.verdict) === "wrong";
  const guess = () => assumedNow.isGuess(props.point.kind === "decision" ? props.point.decision : props.point.fork);
  return (
    <li id={`point-${props.point.id}`} class={["decision-point", { guessed: guess(), wrong: wrong() }]}>
      <Show when={!props.first}>
        <hr />
      </Show>
      <div class="timeline-middle">
        {props.point.kind === "decision" ? (
          <svg class="point-mark" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="6" />
          </svg>
        ) : (
          <svg class="point-mark road" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
            <path d="M12 21v-7M12 14 6 7M12 14l6-7M6 7V3M18 7V3" />
          </svg>
        )}
      </div>
      <div class="timeline-end point-body">
        <Fold>
          <Fold.Trigger look="link" class="point-head">
            <Show
              when={props.point.kind === "decision" ? props.point.decision : null}
              fallback={
                <Show when={props.point.kind === "road" ? props.point.fork : null}>
                  {(fork) => <span class="point-title">{fork().title ?? fork().chose}</span>}
                </Show>
              }
            >
              {(decision) => <span class={["point-title", { untitled: !decision().title }]}>{decision().title ?? NO_TITLE}</span>}
            </Show>
          </Fold.Trigger>
          <Show when={props.point.kind === "decision" ? props.point.decision : null}>{(decision) => <p class="point-what">{decision().what}</p>}</Show>
          {/* a fork in the road shows its roads at once: that is what it is */}
          <Show when={props.point.kind === "road" ? props.point.fork : null}>{(fork) => <Fork.Roads fork={fork()} />}</Show>
          <Fold.Panel>
            <div class="point-reasons">
              <Show
                when={props.point.kind === "decision" ? props.point.decision : null}
                fallback={<Show when={props.point.kind === "road" ? props.point.fork : null}>{(fork) => <Fork.Reason fork={fork()} />}</Show>}
              >
                {(decision) => (
                  <>
                    {/* its title and what was done head the point already */}
                    <DecisionText.Mark decision={decision()} />
                    <DecisionText.Reasons decision={decision()} />
                    <DecisionText.Design decision={decision()} />
                  </>
                )}
              </Show>
            </div>
          </Fold.Panel>
        </Fold>
        <Show when={forks().length > 0}>
          <ul class="timeline timeline-vertical timeline-compact timeline-snap-icon point-forks">
            {/* one list, by id: a fork pending in the reader's review stays in place once it is said */}
            <For each={forks()} keyed={(fork) => fork.comment.id}>
              {(fork) => <Branch by={fork().by} comment={fork().comment} state={fork().state} grows={drawn} />}
            </For>
          </ul>
        </Show>
        {/* another road, said by the reader: only where the road forked */}
        <Show when={props.point.kind === "road" && props.spot !== null && hostNow.canComment() ? props.spot : null}>{(spot) => <Composer spot={spot()} forkOf={props.point.id} />}</Show>
      </div>
      <Show when={!props.last}>
        <hr />
      </Show>
    </li>
  );
}
