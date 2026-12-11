import { For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";
import { Refresh as RefreshIcon } from "../Icons";

// A room's projects as tabs, each a link to the same page for that project;
// what acts on the page shown sits at the row's end.

export function ProjectTabs(props: { readonly projects: ReadonlyArray<string>; readonly current: string; readonly href: (project: string) => string; readonly children?: JSX.Element }) {
  return (
    <div class="project-tabs">
      <nav class="tabs tabs-border" aria-label="Projects">
        <For each={props.projects}>
          {(project) => (
            <a class="tab" href={props.href(project)} aria-current={project === props.current ? "page" : undefined}>
              {project}
            </a>
          )}
        </For>
      </nav>
      <Show when={props.children}>
        <div class="project-tabs-end">{props.children}</div>
      </Show>
    </div>
  );
}

/** Read the page again from its host. */
ProjectTabs.Refresh = function Refresh(props: { readonly refreshing: boolean; readonly refresh: () => void }) {
  return (
    <button type="button" class="btn btn-ghost btn-sm" disabled={props.refreshing} onClick={() => props.refresh()}>
      <Show when={props.refreshing} fallback={<RefreshIcon size={14} />}>
        <span class="loading loading-spinner loading-xs" aria-hidden="true" />
      </Show>
      {props.refreshing ? "Refreshing" : "Refresh"}
    </button>
  );
};
