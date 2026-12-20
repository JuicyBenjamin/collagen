import { For, Show } from "solid-js";
import type { Design } from "~/data";
import { KindIcon } from "~/components/KindIcon";

/** The canvases the review and the tickets it came from were designed on,
 *  read before its decisions: each person's pick, what was said on it, and
 *  the canvas a click away, opened at the pick. */
export function Designs(props: { designs: ReadonlyArray<Design> }) {
  return (
    <section class="designs" aria-label="Designs">
      <For each={props.designs}>
        {(design) => (
          <article class="design">
            <header class="design-head">
              <KindIcon kind={design.ticket.kind} />
              <span class="design-for">{design.ticket.title}</span>
              <a class="link link-primary" href={design.canvas.path}>
                {design.canvas.name}
              </a>
            </header>
            <Show
              when={design.picks.length > 0}
              fallback={<p class="design-none">{design.proposals === 1 ? "1 design" : `${design.proposals} designs`}, none picked</p>}
            >
              <ul class="list">
                <For each={design.picks}>
                  {(pick) => (
                    <li class="list-row design-pick">
                      <div class="design-body">
                        <a class="link design-title" href={pick.path}>
                          {pick.label} {pick.title}
                        </a>
                        <span class="design-by">{pick.by}'s pick</span>
                        <Show when={pick.note}>{(note) => <p class="design-note">{note()}</p>}</Show>
                        <Show when={pick.said.length > 0}>
                          <ul class="design-said">
                            <For each={pick.said}>
                              {(said) => (
                                <li>
                                  <span class={["badge badge-sm badge-soft", { "badge-success": said.kind === "like", "badge-error": said.kind === "dislike" }]}>{said.kind}</span>
                                  <span class="design-who">
                                    {said.by}
                                    {said.screen ? ` on ${said.screen}` : ""}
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
