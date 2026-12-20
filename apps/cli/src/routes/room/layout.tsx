import { useEffect, type ReactNode } from "react";
import { useKeyboard } from "@opentui/react";
import { useAtomSet, useAtomValue } from "@effect/atom-react";
import { AsyncResult } from "effect/reactivity";
import { ticketName } from "@collagen/p2p";
import { RESTART_EXIT_CODE } from "../../services/Updates";
import { Panel } from "../../components/Panel";
import { captureAtom, focusAtom, leftEdgeAtom } from "../../components/focus";
import { keyDebug } from "../../components/keys";
import { to, useRouter, type Route } from "../../app/router";
import { roomAtom } from "../atoms";
import { openAuditPageAtom } from "./review/atoms";
import { installAppUpdateAtom, standingAtom } from "./atoms";
import { ticketsAtom } from "./overview/components/Tickets/atoms";
import { Crumb } from "./components/Crumb/Crumb";
import { Footer } from "./components/Footer/Footer";
import { Keys } from "./components/Keys/Keys";
import { Sidebar } from "./components/Sidebar/Sidebar";
import { StatusLine } from "./components/StatusLine/StatusLine";
import { TabBar } from "./components/TabBar/TabBar";
import { TABS, useTabs } from "./tabs";

/** Room layout: status line · the rooms sidebar beside the room panel (tab
 *  bar + the active tab as children) · footer. Owns
 *  the global accelerators; each section is a Focusable that owns its own
 *  keys. The room IS the container — it absorbs all free vertical space so
 *  the footer stays pinned and resizes don't reflow. */
export function RoomLayout({ children, onExit }: { children: ReactNode; onExit: (code?: number) => void }) {
  const { route, navigate } = useRouter();
  // a ticket is a page of its own inside the room: crumb instead of tabs
  const page = typeof route === "object" ? route : null;
  const tickets = AsyncResult.getOrElse(useAtomValue(ticketsAtom), () => [] as const);
  const goalOf = (ticketId: string) => {
    const ticket = tickets.find((candidate) => candidate.id === ticketId);
    return ticket ? ticketName(ticket) : `ticket ${ticketId.slice(0, 8)}`;
  };
  // what the crumb says, and where esc / ← go from here
  // the trail of names above a route: overview › ticket › transcripts › …
  const trailOf = (destination: Route): ReadonlyArray<string> =>
    typeof destination === "string"
      ? [destination === "room/pulls" ? "pull requests" : destination === "room/merges" ? "merges" : destination === "room/board" ? "board" : "overview"]
      : destination.name === "room/ticket"
        ? [...trailOf(destination.back ?? "room/overview"), goalOf(destination.ticketId)]
        : destination.name === "room/transcripts"
          ? [...trailOf(destination.back), "transcripts"]
          : destination.name === "room/attach"
            ? [...trailOf(destination.back), "attach"]
            : destination.name === "room/review"
              ? [...trailOf(destination.back), "decisions"]
              : destination.name === "room/people"
                ? [...trailOf(destination.back), "people"]
                : destination.name === "room/waiting"
                  ? [...trailOf(destination.back), "waiting"]
                  : destination.name === "room/log"
                    ? [...trailOf(destination.back), "activity log"]
                : destination.name === "settings/global"
                  ? [...trailOf(destination.back), "global settings"]
                  : destination.name === "settings"
                    ? ["settings"]
                  : [...trailOf(destination.back), destination.file];
  const crumb =
    page === null
      ? null
      : page.name === "room/ticket"
        ? // opened from an epic's page, back to it — its list under the cursor; from the merges or the board, back to them
          { trail: trailOf(page.back ?? "room/overview"), label: goalOf(page.ticketId), back: page.back ?? ("room/overview" as const), focus: page.back === "room/pulls" ? "pulls" : page.back === "room/merges" ? "merges" : page.back === "room/board" ? "board" : page.back ? "ticket-parts" : "tickets" }
        : page.name === "room/transcripts"
          ? { trail: trailOf(page.back), label: "transcripts", back: page.back, focus: typeof page.back === "object" ? "ticket-diagnostics" : "tickets" }
          : page.name === "room/attach"
            ? { trail: trailOf(page.back), label: "attach", back: page.back, focus: "ticket-diagnostics" }
            : page.name === "room/review"
              ? { trail: trailOf(page.back), label: "decisions", back: page.back, focus: "ticket-review" }
              : page.name === "room/people"
                ? { trail: trailOf(page.back), label: "people", back: page.back, focus: "people" }
                : page.name === "room/waiting" || page.name === "room/log"
                  ? { trail: trailOf(page.back), label: page.name === "room/log" ? "activity log" : "waiting", back: page.back, focus: typeof page.back === "string" ? "tabs" : "crumb" }
                : page.name === "settings/global"
                  ? { trail: trailOf(page.back), label: "global settings", back: page.back, focus: "tabs" }
                  : page.name === "settings"
                    ? { trail: [], label: "settings", back: "room/overview" as const, focus: "tabs" }
                  : { trail: trailOf(page.back), label: page.file, back: page.back, focus: "transcript-files" };
  const goBack = () => {
    if (!crumb) return;
    navigate(crumb.back);
    setFocus(crumb.focus);
  };
  // on a page, ← past the left edge is back; on the tabs it reaches the rail as before
  const setLeftEdge = useAtomSet(leftEdgeAtom);
  useEffect(() => {
    setLeftEdge(crumb ? () => goBack : null);
    return () => setLeftEdge(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on where we are
  }, [setLeftEdge, page?.name, page && "ticketId" in page ? page.ticketId : "", page && "subject" in page ? page.subject : "", page && "path" in page ? page.path : "", page?.name === "room/attach" || page?.name === "room/review" ? page.ticketId : ""]);
  const { jump } = useTabs();
  const setFocus = useAtomSet(focusAtom);
  const captured = useAtomValue(captureAtom) !== null;
  const room = AsyncResult.getOrElse(useAtomValue(roomAtom), () => ({ id: "", name: "…" }));
  const roomName = room.name;
  const openAudit = useAtomSet(openAuditPageAtom);
  const standing = AsyncResult.getOrElse(useAtomValue(standingAtom), () => null);
  // beside the room's name: what is in the way, and who wants in when we may let them
  const waiting = standing?.mayLetIn ? standing.waiters.length : 0;
  const note = [...(standing?.brief ? [standing.brief] : []), ...(waiting > 0 ? [`${waiting} waiting (w)`] : [])].join(" · ");
  const installUpdate = useAtomSet(installAppUpdateAtom);
  const installed = useAtomValue(installAppUpdateAtom);

  // an update was installed: hand the terminal back and let the bin shim
  // start the new version in our place
  useEffect(() => {
    if (AsyncResult.isSuccess(installed) && installed.value === true) onExit(RESTART_EXIT_CODE);
  }, [installed, onExit]);

  // the cursor starts on the tab bar whenever the room frame appears
  useEffect(() => {
    setFocus("tabs");
  }, [setFocus]);

  // Global accelerators: work wherever the cursor is, unless a section has
  // captured the keyboard (folder picker).
  useKeyboard((key) => {
    keyDebug("room", key, captured ? "captured" : undefined);
    if (captured) return;
    if (key.name === "q") return onExit();
    // shift: the audit page, in the browser
    if (key.name === "a" && key.shift) return room.id ? openAudit({ roomId: room.id }) : undefined;
    // shift: the global settings, straight from wherever in the room
    if (key.name === "s" && key.shift) return navigate(to.globalSettings(route));
    if (key.name === "s") return navigate("settings");
    if (key.name === "i") return navigate("you");
    // who wants in, and the log: from wherever in the room, back to where it was
    if (key.name === "w") return navigate(to.waiting(route));
    if (key.name === "l") return navigate(to.log(route));
    if (key.name === "u") return installUpdate({});
    // a tab by its number on the bar
    const numbered = /^[1-9]$/.test(key.name) ? TABS[Number(key.name) - 1] : undefined;
    if (numbered) return jump(numbered);
    if (key.name === "escape") {
      // inside a page (ticket, transcripts), esc is "back"; on a tab, back to the tab bar
      if (crumb) return goBack();
      return setFocus("tabs");
    }
  });

  return (
    <>
      <StatusLine />
      <box flexDirection="row" marginTop={1} flexGrow={1} flexShrink={1}>
        <Sidebar />
        <Panel title={crumb ? `${roomName} › ${page?.name === "room/ticket" ? "ticket" : page?.name === "room/transcripts" ? "transcripts" : page?.name === "room/attach" ? "attach" : page?.name === "room/review" ? "decisions" : page?.name === "room/people" ? "people" : page?.name === "room/waiting" ? "waiting" : page?.name === "room/log" ? "activity log" : "transcript"}` : roomName} {...(note ? { note } : {})} grow>
          {crumb ? <Crumb trail={crumb.trail} label={crumb.label} onBack={goBack} /> : <TabBar />}
          {children}
          <Keys />
        </Panel>
      </box>
      <Footer />
    </>
  );
}
