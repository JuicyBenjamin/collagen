import { Focusable } from "../../../../components/Focusable";
import { theme } from "../../../../app/theme";

/** A row of tabs of the projects held here, in the person's order, the one
 *  shown bright: ←→ show the next one's; ↓ into what is under it; o its web page. */
export function ProjectTabs({ id, projects, shown, pick, open }: { id: string; projects: ReadonlyArray<string>; shown: string; pick: (project: string) => void; open: (project: string) => void }) {
  const index = projects.indexOf(shown);
  return (
    <Focusable
      id={id}
      flexShrink={0}
      hint="←→ switch project · ↓ into the list · o in browser"
      onKey={(key) => {
        if (key.name === "left" && index > 0) return pick(projects[index - 1]!), true;
        if (key.name === "right" && index < projects.length - 1) return pick(projects[index + 1]!), true;
        if (key.name === "o") return open(shown), true;
        return false;
      }}
    >
      {(focused) => (
        <text wrapMode="none" truncate>
          <span fg={theme.accent}>{focused ? "› " : "  "}</span>
          {projects.map((project, position) => (
            <span key={project}>
              {position > 0 ? "   " : ""}
              <span fg={project === shown ? (focused ? theme.accent : theme.fg) : theme.dim}>{project}</span>
            </span>
          ))}
        </text>
      )}
    </Focusable>
  );
}
