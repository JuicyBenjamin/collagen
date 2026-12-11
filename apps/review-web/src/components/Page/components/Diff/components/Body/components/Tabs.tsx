import { Show } from "solid-js";
import type { GeneratedFile, LockFile, MigrationFile, TestFile, TranslationSet } from "~/data";
import { Masked } from "~/components/Masked";
import { showTab, tab } from "~/testsNow";

/** The code, how it works, the tests, the stories and the lockfiles: tabs under the header,
 *  always there — the code's alone when there is nothing else — so what comes
 *  under them stands in the same place whatever the review holds. How it
 *  works when the change has a machine drawn; tests and stories, counted,
 *  when it has them. */
export function Tabs(props: { tests: ReadonlyArray<TestFile>; stories: ReadonlyArray<TestFile>; lockfiles: ReadonlyArray<LockFile>; generated: ReadonlyArray<GeneratedFile>; translations: ReadonlyArray<TranslationSet>; migrations: ReadonlyArray<MigrationFile>; files: number; machine: boolean }) {
  return (
    <div class="diff-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={tab() === "code" ? "true" : "false"} class={{ on: tab() === "code" }} onClick={() => showTab("code")}>
        Code <span class="tab-count">{props.files}</span>
      </button>
      <Show when={props.machine}>
        <button type="button" role="tab" aria-selected={tab() === "machine" ? "true" : "false"} class={{ on: tab() === "machine" }} onClick={() => showTab("machine")}>
          How it works
        </button>
      </Show>
      <Show when={props.tests.length > 0}>
        <button type="button" role="tab" aria-selected={tab() === "tests" ? "true" : "false"} class={{ on: tab() === "tests" }} onClick={() => showTab("tests")}>
          Tests <span class="tab-count">{props.tests.reduce((count, file) => count + file.tests.length, 0)}</span>
        </button>
      </Show>
      <Show when={props.stories.length > 0}>
        <button type="button" role="tab" aria-selected={tab() === "stories" ? "true" : "false"} class={{ on: tab() === "stories" }} onClick={() => showTab("stories")}>
          Stories <span class="tab-count">{props.stories.reduce((count, file) => count + file.tests.length, 0)}</span>
        </button>
      </Show>
      <Show when={props.lockfiles.length > 0}>
        <button type="button" role="tab" aria-selected={tab() === "lockfiles" ? "true" : "false"} class={{ on: tab() === "lockfiles" }} onClick={() => showTab("lockfiles")}>
          {/* counted by the packages they move; a lockfile not read as packages counts as one */}
          Lockfiles <span class="tab-count">{props.lockfiles.reduce((count, file) => count + (file.packages?.length ?? 1), 0)}</span>
        </button>
      </Show>
      <Show when={props.generated.length > 0}>
        <button type="button" role="tab" aria-selected={tab() === "generated" ? "true" : "false"} class={{ on: tab() === "generated" }} onClick={() => showTab("generated")}>
          Generated <span class="tab-count">{props.generated.length}</span>
        </button>
      </Show>
      <Show when={props.translations.length > 0}>
        <button type="button" role="tab" aria-selected={tab() === "translations" ? "true" : "false"} class={{ on: tab() === "translations" }} onClick={() => showTab("translations")}>
          {/* counted by the keys they move; a set not read as keys counts as one */}
          Translations <span class="tab-count">{props.translations.reduce((count, set) => count + (set.keys?.length ?? 1), 0)}</span>
        </button>
      </Show>
      <Show when={props.migrations.length > 0}>
        <button type="button" role="tab" aria-selected={tab() === "migrations" ? "true" : "false"} class={{ on: tab() === "migrations" }} onClick={() => showTab("migrations")}>
          Migrations <span class="tab-count">{props.migrations.length}</span>
        </button>
      </Show>
    </div>
  );
}

/** The tabs before the diff is read: the code's, how it works when the
 *  review has a machine, and the tests — each counted as last time. */
Tabs.Skeleton = function Skeleton(props: { machine: boolean; tests: number; files: number }) {
  return (
    <div class="tabs sk" aria-hidden="true">
      <button type="button" tabindex={-1} class="on">
        <Masked>{props.files > 0 ? `Code ${props.files}` : "Code"}</Masked>
      </button>
      <Show when={props.machine}>
        <button type="button" tabindex={-1}>
          <Masked>How it works</Masked>
        </button>
      </Show>
      <Show when={props.tests > 0}>
        <button type="button" tabindex={-1}>
          <Masked>{`Tests ${props.tests}`}</Masked>
        </button>
      </Show>
    </div>
  );
};
