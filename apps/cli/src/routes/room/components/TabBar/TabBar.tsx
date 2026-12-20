import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { Focusable } from "../../../../components/Focusable";
import { focusAtom, nearestFocusable } from "../../../../components/focus";
import { isEnter } from "../../../../components/keys";
import { theme } from "../../../../app/theme";
import { roomAtom } from "../../../atoms";
import { rosterAtom } from "../../atoms";
import { boardEpicAtom, boardKindsAtom, openBoardPageAtom } from "../../board/atoms";
import { mergesShownAtom, openMergesPageAtom } from "../../merges/atoms";
import { openPullsPageAtom, pullsShownAtom } from "../../pulls/atoms";
import { TAB_LABEL, TABS, useTabs } from "../../tabs";

/** The tab bar is a section: hover it and ←→ switch tabs (← past the first
 *  tab leaves for whatever sits to the left — the rooms rail); ↓ (or enter)
 *  drops the cursor into whatever section sits below. Also carries the
 *  room's vitals — who is online. No counts on the tabs: the
 *  trace and the outbox are logs that only grow, so their size says nothing
 *  a person would act on. A number earns its place here only when it means
 *  "you have something to do". */
export function TabBar() {
  const { active, jump } = useTabs();
  const setFocus = useAtomSet(focusAtom);
  const peers = AsyncResult.getOrElse(useAtomValue(rosterAtom), () => [] as const);
  const openMergesPage = useAtomSet(openMergesPageAtom);
  const mergesShown = useAtomValue(mergesShownAtom).shown;
  const openPullsPage = useAtomSet(openPullsPageAtom);
  const pullsShown = useAtomValue(pullsShownAtom).shown;
  const openBoardPage = useAtomSet(openBoardPageAtom);
  const boardEpic = useAtomValue(boardEpicAtom);
  const boardKinds = useAtomValue(boardKindsAtom);
  const roomId = AsyncResult.getOrElse(useAtomValue(roomAtom), () => ({ id: "", name: "" })).id;

  const online = peers.filter((peer) => !peer.away).length + 1;

  return (
    <Focusable
      id="tabs"
      // one row, always: a page that grows must not push the bar off its line
      flexShrink={0}
      // o first on the merges tab: a long hint loses its middle
      hint={`${active === "room/pulls" || active === "room/merges" || active === "room/board" ? "o in browser · " : ""}←→ switch tab · ↓ into the tab · 1-7 jump · l activity log · A audit · c copy invite · s settings · S global · i you · q quit`}
      onKey={(key) => {
        const index = TABS.indexOf(active);
        if (key.name === "left" && index > 0) return jump(TABS[index - 1]!), true;
        if (key.name === "right" && index < TABS.length - 1) return jump(TABS[index + 1]!), true;
        // o on the merges tab: the shown project's merges as a web page, the latest first
        if (key.name === "o" && active === "room/pulls") return openPullsPage(pullsShown === undefined ? {} : { project: pullsShown }), true;
        if (key.name === "o" && active === "room/merges") return openMergesPage(mergesShown === undefined ? {} : { project: mergesShown }), true;
        // …and on the board's, the board as it is read there
        if (key.name === "o" && active === "room/board" && roomId) return openBoardPage({ roomId, epic: boardEpic, kinds: boardKinds }), true;
        // enter behaves like ↓: hand the cursor to whatever sits below
        if (isEnter(key)) {
          const below = nearestFocusable("tabs", "down");
          if (below !== null) setFocus(below);
          return true;
        }
        // ←/→ at the ends are not ours: ← from the first tab reaches the rooms rail
        return false;
      }}
    >
      {(focused) => (
        // the tabs whole, always; the room's vitals in what is left
        <box flexDirection="row">
          <text wrapMode="none" flexShrink={0}>
            <span fg={focused ? theme.accent : theme.dim}>{focused ? "› " : "  "}</span>
            {TABS.map((tab, index) => (
              <span key={tab} fg={active === tab ? theme.accent : theme.dim}>
                {index > 0 ? "  " : ""}[{index + 1}] {TAB_LABEL[tab]}
              </span>
            ))}
          </text>
          <text truncate wrapMode="none" flexShrink={1} minWidth={0}>
            <span fg={theme.dim}>  ·  </span>
            <span fg={theme.fg}>{online} online</span>
          </text>
        </box>
      )}
    </Focusable>
  );
}
