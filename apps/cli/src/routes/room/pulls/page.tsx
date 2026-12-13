import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { theme } from "../../../app/theme";
import { ProjectTabs } from "../components/ProjectTabs";
import { openPullsPageAtom, pullsProjectAtom, pullsShownAtom } from "./atoms";
import { List } from "./components/List";

/** The pull requests tab: one project's open pull requests at a time, under
 *  a row of tabs of the projects held here in the person's order. */
export function PullsPage() {
  const { projects, shown } = useAtomValue(pullsShownAtom);
  const setProject = useAtomSet(pullsProjectAtom);
  const openPage = useAtomSet(openPullsPageAtom);

  return (
    <box flexDirection="column" marginTop={1} flexGrow={1} flexShrink={1} overflow="hidden">
      {shown === undefined ? (
        <text fg={theme.dim} truncate wrapMode="none">
          {"  "}no projects here
        </text>
      ) : (
        <>
          <ProjectTabs id="pulls-projects" projects={projects} shown={shown} pick={setProject} open={(project) => openPage({ project })} />
          <List key={shown} project={shown} />
        </>
      )}
    </box>
  );
}
