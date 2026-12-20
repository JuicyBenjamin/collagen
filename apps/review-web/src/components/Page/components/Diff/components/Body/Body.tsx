import { createEffect, createMemo, For, Show } from "solid-js";
import {
  toolOf,
  type Decision,
  type Hunk as HunkData,
  type ReviewPageData,
  type Unit as UnitData,
} from "~/data";
import { assumedNow } from "~/assumedNow";
import { diffNow } from "~/diffNow";
import { Tabs as TabsRoot, TabsPanel } from "@ui-sdk/solid/tabs";
import { showTab, tab, type Tab } from "~/testsNow";
import { viewed } from "~/viewedNow";
import { Unit } from "../Unit";
import { BareDecision } from "./components/BareDecision";
import { Forks } from "./components/Forks";
import { Machine } from "./components/Machine";
import { Outside } from "./components/Outside";
import { Generated } from "./components/Generated";
import { Migrations } from "./components/Migrations";
import { Translations } from "./components/Translations";
import { Lockfiles } from "./components/Lockfiles";
import { Tabs } from "./components/Tabs";
import { lastTabs } from "../../lastTabs";
import { Tests } from "./components/Tests";
import { Timeline } from "./components/Timeline";
import { TypesBanner } from "./components/TypesBanner";

/** The diff once read: an offer of type hints per language in it, its
 *  units (else its decisions alone, with no code), what falls outside it,
 *  and where the diff came from. Its tests are apart, in a tab of their own,
 *  and so is how it works, when its author drew that. */
export function Body(props: { data: ReviewPageData }) {
  const hunks = createMemo(
    () =>
      new Map<string, HunkData>((props.data.grouped?.hunks ?? []).map((hunk) => [hunk.id, hunk])),
  );
  const decisions = createMemo(
    () => new Map(props.data.review.decisions.map((decision) => [decision.id, decision])),
  );
  // the units each decision shaped — a decision spanning units links the others
  const unitsOf = createMemo(() => {
    const byDecision = new Map<string, Array<UnitData>>();
    for (const unit of props.data.grouped?.units ?? [])
      for (const decisionId of unit.decisions)
        byDecision.set(decisionId, [...(byDecision.get(decisionId) ?? []), unit]);
    return byDecision;
  });
  const tests = () => props.data.grouped?.tests ?? [];
  const stories = () => props.data.grouped?.stories ?? [];
  const lockfiles = () => props.data.grouped?.lockfiles ?? [];
  const generated = () => props.data.grouped?.generated ?? [];
  const translations = () => props.data.grouped?.translations ?? [];
  const migrations = () => props.data.grouped?.migrations ?? [];
  // the Decisions tab's points: every decision and fork in the road
  const points = () => props.data.review.decisions.length + props.data.review.forks.length;
  // the files read apart from the code: the tests, stories, lockfiles, generated files and translations
  const apartFiles = () => new Set([...[...tests(), ...stories(), ...lockfiles(), ...generated(), ...migrations()].map((file) => file.file), ...(props.data.grouped?.hunks ?? []).filter((hunk) => translations().some((set) => set.hunks.includes(hunk.id))).map((hunk) => hunk.file)]);
  // the files the Code tab holds: every changed file but those read apart, as "files viewed" counts them
  const codeFiles = () => {
    const testFiles = apartFiles();
    return new Set((props.data.grouped?.hunks ?? []).map((hunk) => hunk.file).filter((file) => !testFiles.has(file))).size;
  };
  // the tab asked for, if this review has what it shows
  const shown = () =>
    tab() === "tests" && tests().length > 0
      ? "tests"
      : tab() === "stories" && stories().length > 0
        ? "stories"
        : tab() === "lockfiles" && lockfiles().length > 0
          ? "lockfiles"
          : tab() === "generated" && generated().length > 0
            ? "generated"
            : tab() === "translations" && translations().length > 0
              ? "translations"
              : tab() === "migrations" && migrations().length > 0
                ? "migrations"
            : tab() === "decisions" && points() > 0
            ? "decisions"
            : tab() === "machine" && props.data.review.machine
            ? "machine"
            : "code";
  // the files a mark can be for, as this diff has them — tests, stories and lockfiles are read apart, not viewed
  createEffect(
    () => props.data.grouped?.hunks ?? [],
    (all) => {
      const testFiles = apartFiles();
      viewed.setFiles(all.filter((hunk) => !testFiles.has(hunk.file)));
      diffNow.set(all, props.data.source.kind === "clone", props.data.commit);
    },
  );
  // the tests and the code's files counted, for the tabs' placeholder next time
  createEffect(
    () => ({ tests: tests().reduce((count, file) => count + file.tests.length, 0), files: codeFiles() }),
    (counts) => {
      lastTabs.keep(counts);
    },
  );
  // decisions guessed, not told: every decision and fork drawn knows it
  createEffect(
    () => props.data.review.assumed,
    (assumed) => {
      assumedNow.setAssumed(assumed);
    },
  );
  createEffect(
    () => (props.data.review.claimed ? props.data.review.authorName : undefined),
    (by) => {
      assumedNow.setClaimedBy(by);
    },
  );
  return (
    <>
      {/* one offer per language the review's code is in */}
      <For
        each={[
          ...new Set(
            (props.data.grouped?.hunks ?? [])
              .map((hunk) => toolOf(hunk.file))
              .filter((tool) => tool !== null),
          ),
        ]}
      >
        {(tool) => <TypesBanner tool={tool} />}
      </For>
      <TabsRoot value={shown()} onValueChange={(value) => showTab(value as Tab)}>
      <Tabs tests={tests()} stories={stories()} lockfiles={lockfiles()} generated={generated()} translations={translations()} migrations={migrations()} files={codeFiles()} machine={props.data.review.machine !== undefined} decisions={points()} />
      <TabsPanel value="tests">
        <Tests files={tests()} kind="test" hunks={hunks()} decisions={decisions()} />
      </TabsPanel>
      <TabsPanel value="stories">
        <Tests files={stories()} kind="story" hunks={hunks()} decisions={decisions()} />
      </TabsPanel>
      <TabsPanel value="lockfiles">
        <Lockfiles files={lockfiles()} hunks={hunks()} />
      </TabsPanel>
      <TabsPanel value="generated">
        <Generated files={generated()} hunks={hunks()} />
      </TabsPanel>
      <TabsPanel value="translations">
        <Translations sets={translations()} hunks={hunks()} />
      </TabsPanel>
      <TabsPanel value="migrations">
        <Migrations files={migrations()} hunks={hunks()} />
      </TabsPanel>
      <TabsPanel value="decisions">
        <Timeline decisions={props.data.review.decisions} forks={props.data.review.forks} units={props.data.grouped?.units ?? []} hunks={hunks()} />
      </TabsPanel>
      <TabsPanel value="machine">
        <Show when={props.data.review.machine}>{(machine) => <Machine machine={machine()} />}</Show>
      </TabsPanel>
      <TabsPanel value="code">
      <Show
        when={props.data.grouped}
        fallback={
          <>
            {/* by id: the data is read again whenever the review moves (a draft
                accepted, a guess answered), and what was folded stays folded */}
            <For each={props.data.review.decisions} keyed={(decision) => decision.id}>
              {(decision) => <BareDecision decision={decision()} reason={props.data.source.detail} />}
            </For>
            <Forks title="Forks in the road" forks={props.data.review.forks} />
          </>
        }
      >
        {(grouped) => (
          <>
            {/* by id, so a unit's folded decisions stay folded when the data is read again */}
            <For each={grouped().units} keyed={(unit) => unit.id}>
              {(unit) => (
                <Unit
                  unit={unit()}
                  of={grouped().units.find((other) => other.id === unit().uses?.of)}
                  hunks={hunks()}
                  decisions={decisions()}
                  unitsOf={unitsOf()}
                  unmatched={grouped().unmatched}
                />
              )}
            </For>
            <Outside
              decisions={grouped()
                .outside.map((id) => decisions().get(id))
                .filter((decision): decision is Decision => decision !== undefined)}
              unmatched={grouped().unmatched}
            />
            <Forks title="Forks outside the diff" forks={grouped().looseForks} />
          </>
        )}
      </Show>
      </TabsPanel>
      </TabsRoot>
      <footer class="note">
        <p>
          A review or comment sent from here goes to the pull request on its host, in your name,
          and your verdict on the collagen ticket, as your take.
        </p>
        <p title={props.data.source.detail}>
          {props.data.source.kind === "clone"
            ? "Diff read from your own clone."
            : props.data.source.kind === "host"
              ? "Diff read from the host, not your clone."
              : `No diff: ${props.data.source.detail}`}
        </p>
      </footer>
    </>
  );
}
