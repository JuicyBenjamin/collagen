import { For, Show } from "solid-js";
import type { AuditPage } from "~/data";
import { PanelSkeleton } from "./PanelSkeleton";
import { Pending } from "./Pending";

const SUB = "Runs your steering began without asking, most first";

/** What the person's steering started on its own — act, then tell or just
 *  do it, never their yes to one run — by kind of run, with the setting that
 *  started it: the one at the top is where a setting does the most. */
export function Started(props: { started: AuditPage["started"] }) {
  const top = () => Math.max(1, ...props.started.map((row) => row.runs));
  return (
    <section class="audit-panel">
      <h2>Started by steering</h2>
      <p class="audit-sub">{SUB}</p>
      <Show when={props.started.length > 0} fallback={<p class="audit-none">None</p>}>
        <div class="audit-grid audit-started" role="table" aria-label="Runs your steering started, by kind and setting">
          <div class="audit-grid-head" role="row">
            <span role="columnheader">Kind</span>
            <span role="columnheader">Setting</span>
            <span role="columnheader" class="audit-number">
              Runs
            </span>
          </div>
          <For each={props.started}>
            {(row) => (
              <div class="audit-grid-row" role="row">
                <span role="cell">{row.kind}</span>
                <span role="cell" class="audit-sub audit-flat">
                  {row.setting}
                </span>
                <span role="cell" class="audit-share audit-number">
                  <span class="audit-track">
                    <i style={{ width: `${Math.max(1, (row.runs / top()) * 100)}%` }} />
                  </span>
                  {row.runs}
                </span>
              </div>
            )}
          </For>
        </div>
      </Show>
    </section>
  );
}

Started.Skeleton = () => (
  <PanelSkeleton title="Started by steering" pending={SUB}>
    <div class="audit-grid audit-started">
      <div class="audit-grid-head">
        <span>Kind</span>
        <span>Setting</span>
        <span class="audit-number">Runs</span>
      </div>
      <For each={[0, 1, 2]}>
        {() => (
          <div class="audit-grid-row">
            <span>
              <Pending>Investigations</Pending>
            </span>
            <span>
              <Pending>Investigations</Pending>
            </span>
            <span class="audit-number">
              <Pending>11</Pending>
            </span>
          </div>
        )}
      </For>
    </div>
  </PanelSkeleton>
);
