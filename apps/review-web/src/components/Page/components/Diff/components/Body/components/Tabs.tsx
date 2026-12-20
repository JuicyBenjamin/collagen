import { Show } from "solid-js";
import { TabsList, TabsTab } from "@ui-sdk/solid/tabs";
import type { GeneratedFile, LockFile, MigrationFile, TestFile, TranslationSet } from "~/data";
import { Masked } from "~/components/Masked";

/** The code, how its files connect, how it works, the decisions, the tests, the stories and the lockfiles: tabs under the header,
 *  always there — the code's alone when there is nothing else — so what comes
 *  under them stands in the same place whatever the review holds. How it
 *  works when the change has a machine drawn; decisions, tests and stories,
 *  counted, when it has them. */
export function Tabs(props: { tests: ReadonlyArray<TestFile>; stories: ReadonlyArray<TestFile>; lockfiles: ReadonlyArray<LockFile>; generated: ReadonlyArray<GeneratedFile>; translations: ReadonlyArray<TranslationSet>; migrations: ReadonlyArray<MigrationFile>; files: number; diagram: boolean; machine: boolean; decisions: number }) {
  return (
    <TabsList class="tabs tabs-border diff-tabs" aria-label="Review">
      <TabsTab class="tab" value="code">
        Code <span class="tab-count">{props.files}</span>
      </TabsTab>
      <Show when={props.diagram}>
        <TabsTab class="tab" value="diagram">
          Diagram
        </TabsTab>
      </Show>
      <Show when={props.machine}>
        <TabsTab class="tab" value="how-it-works">
          How it works
        </TabsTab>
      </Show>
      <Show when={props.decisions > 0}>
        <TabsTab class="tab" value="decisions">
          {/* the decisions and the forks in the road, one point each */}
          Decisions <span class="tab-count">{props.decisions}</span>
        </TabsTab>
      </Show>
      <Show when={props.tests.length > 0}>
        <TabsTab class="tab" value="tests">
          Tests <span class="tab-count">{props.tests.reduce((count, file) => count + file.tests.length, 0)}</span>
        </TabsTab>
      </Show>
      <Show when={props.stories.length > 0}>
        <TabsTab class="tab" value="stories">
          Stories <span class="tab-count">{props.stories.reduce((count, file) => count + file.tests.length, 0)}</span>
        </TabsTab>
      </Show>
      <Show when={props.lockfiles.length > 0}>
        <TabsTab class="tab" value="lockfiles">
          {/* counted by the packages they move; a lockfile not read as packages counts as one */}
          Lockfiles <span class="tab-count">{props.lockfiles.reduce((count, file) => count + (file.packages?.length ?? 1), 0)}</span>
        </TabsTab>
      </Show>
      <Show when={props.generated.length > 0}>
        <TabsTab class="tab" value="generated">
          Generated <span class="tab-count">{props.generated.length}</span>
        </TabsTab>
      </Show>
      <Show when={props.translations.length > 0}>
        <TabsTab class="tab" value="translations">
          {/* counted by the keys they move; a set not read as keys counts as one */}
          Translations <span class="tab-count">{props.translations.reduce((count, set) => count + (set.keys?.length ?? 1), 0)}</span>
        </TabsTab>
      </Show>
      <Show when={props.migrations.length > 0}>
        <TabsTab class="tab" value="migrations">
          Migrations <span class="tab-count">{props.migrations.length}</span>
        </TabsTab>
      </Show>
    </TabsList>
  );
}

/** The tabs before the diff is read: the code's, its diagram as last time,
 *  how it works when the review has a machine, its decisions, and the tests —
 *  each counted as last time. */
Tabs.Skeleton = function Skeleton(props: { diagram: boolean; machine: boolean; decisions: number; tests: number; files: number }) {
  return (
    <div class="tabs tabs-border diff-tabs sk" aria-hidden="true">
      <span class="tab tab-active">
        <Masked>{props.files > 0 ? `Code ${props.files}` : "Code"}</Masked>
      </span>
      <Show when={props.diagram}>
        <span class="tab">
          <Masked>Diagram</Masked>
        </span>
      </Show>
      <Show when={props.machine}>
        <span class="tab">
          <Masked>How it works</Masked>
        </span>
      </Show>
      <Show when={props.decisions > 0}>
        <span class="tab">
          <Masked>{`Decisions ${props.decisions}`}</Masked>
        </span>
      </Show>
      <Show when={props.tests > 0}>
        <span class="tab">
          <Masked>{`Tests ${props.tests}`}</Masked>
        </span>
      </Show>
    </div>
  );
};
