import { createMemo, For, Show } from "solid-js";
import { NO_TITLE, type Decision, type Fork, type ReviewCanvas } from "~/data";
import { KindIcon } from "~/components/KindIcon";
import { Flow } from "../../Flow";

/** The canvases the review and the tickets it came from were drawn on, read
 *  before its decisions: the final row first, then each person's favorite,
 *  what it was built on, what was said on it, and the canvas a click away,
 *  opened at that row. The final row, and a favorite whose person posted a
 *  take, show drawn — unless a decision is on it: then that decision draws
 *  its spot of it, and the row names the decisions instead. */
export function Canvases(props: { canvases: ReadonlyArray<ReviewCanvas>; decisions: ReadonlyArray<Decision>; forks: ReadonlyArray<Fork> }) {
  // the decisions and forks on each row, by the row's address
  const onRow = createMemo(() => {
    const byRow = new Map<string, Array<{ readonly id: string; readonly title: string }>>();
    for (const point of [...props.decisions.map((decision) => ({ id: decision.id, title: decision.title ?? NO_TITLE, design: decision.design })), ...props.forks.map((fork) => ({ id: fork.id, title: fork.title ?? fork.chose, design: fork.design }))]) {
      const row = point.design && !point.design.hidden ? point.design.row : undefined;
      if (row) byRow.set(row, [...(byRow.get(row) ?? []), { id: point.id, title: point.title }]);
    }
    return byRow;
  });
  return (
    <section class="canvases" aria-label="Canvases">
      <For each={props.canvases}>
        {(each) => (
          <article>
            <header class="canvases-head">
              <KindIcon kind={each.ticket.kind} />
              <span>{each.ticket.title}</span>
              <a class="link link-primary" href={each.canvas.path}>
                {each.canvas.name}
              </a>
            </header>
            <Show
              when={each.chosen.length > 0}
              fallback={
                <p class="canvases-none">
                  {each.rows === 1 ? "1 row" : `${each.rows} rows`}, no favorite
                </p>
              }
            >
              <ul class="list">
                <For each={each.chosen}>
                  {(row) => (
                    <li class="list-row">
                      <div class="chosen">
                        <p class="chosen-title">
                          <a class="link" href={row.path}>
                            {row.label} {row.title}
                          </a>
                          <Show when={row.final}>
                            {(final) => (
                              <span class="badge badge-sm badge-success" title={`set by ${final().by}`}>
                                Final
                              </span>
                            )}
                          </Show>
                        </p>
                        <Show when={row.favoriteOf.length > 0}>
                          <span class="chosen-who">
                            favorite of {row.favoriteOf.map((favorite) => (favorite.took ? `${favorite.by} (take)` : favorite.by)).join(", ")}
                          </span>
                        </Show>
                        <Show when={row.note}>
                          {(note) => <p class="chosen-note">{note()}</p>}
                        </Show>
                        <Show when={row.from.length > 0}>
                          <p class="chosen-from">
                            <span class="chosen-who">from</span>
                            <For each={row.from}>
                              {(built) => (
                                <a class="link" href={built.path} title={built.title}>
                                  {built.label}
                                </a>
                              )}
                            </For>
                          </p>
                        </Show>
                        <Show
                          when={onRow().get(row.path)}
                          fallback={<Show when={row.drawn}>{(drawn) => <Flow row={drawn()} path={row.path} />}</Show>}
                        >
                          {(points) => (
                            <p class="chosen-from">
                              <span class="chosen-who">decisions</span>
                              <For each={points()}>
                                {(point) => (
                                  <a class="link" href={`#point-${point.id}`}>
                                    {point.title}
                                  </a>
                                )}
                              </For>
                            </p>
                          )}
                        </Show>
                        <Show when={row.said.length > 0}>
                          <ul class="chosen-said">
                            <For each={row.said}>
                              {(said) => (
                                <li>
                                  <span
                                    class={[
                                      "badge badge-sm badge-soft",
                                      {
                                        "badge-success": said.kind === "upvote",
                                        "badge-error": said.kind === "downvote",
                                      },
                                    ]}
                                  >
                                    {said.kind}
                                  </span>
                                  <span class="chosen-who">
                                    {said.by}
                                    {said.frame ? ` on ${said.frame}` : ""}
                                  </span>
                                  <span>{said.note}</span>
                                </li>
                              )}
                            </For>
                          </ul>
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
              </ul>
            </Show>
          </article>
        )}
      </For>
    </section>
  );
}
