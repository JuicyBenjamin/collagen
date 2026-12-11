import { createContext, useContext, useState, type ReactNode } from "react";
import type { SettingsTab } from "../services/Places";

/** A route that carries parameters. */
export interface TicketRoute {
  readonly name: "room/ticket";
  readonly ticketId: string;
  /** Where esc / ← go when it was opened from another ticket's page — an
   *  epic's — or from the merges tab or the board; from the list, the list. */
  readonly back?: TicketRoute | "room/pulls" | "room/merges" | "room/board";
}
export interface TranscriptsRoute {
  readonly name: "room/transcripts";
  /** Which collection to list: a subject folder, or "" for all of them. */
  readonly subject: string;
  /** Where esc / ← go. */
  readonly back: Route;
}
export interface AttachRoute {
  readonly name: "room/attach";
  readonly ticketId: string;
  /** Where esc / ← go — the ticket. */
  readonly back: Route;
}
export interface ReviewRoute {
  readonly name: "room/review";
  readonly ticketId: string;
  /** Where esc / ← go — the ticket. */
  readonly back: Route;
}
export interface PeopleRoute {
  readonly name: "room/people";
  /** Where esc / ← go — the overview it was opened from. */
  readonly back: Route;
}
/** Who wants into the room: those waiting on a yes, and those at the door. */
export interface WaitingRoute {
  readonly name: "room/waiting";
  /** Where esc / ← go — where it was opened from. */
  readonly back: Route;
}
/** What this collagen has been doing, line by line. */
export interface LogRoute {
  readonly name: "room/log";
  /** Where esc / ← go — where it was opened from. */
  readonly back: Route;
}
/** The room's steering on a tab — an agent taking the person there (open-settings). */
export interface SettingsRoute {
  readonly name: "settings";
  readonly tab: SettingsTab;
}
export interface GlobalSettingsRoute {
  readonly name: "settings/global";
  /** Where esc goes — the room's steering (g), or the room page S opened it from. */
  readonly back: Route;
  /** the tab it opens on; the first when not said */
  readonly tab?: SettingsTab;
}
export interface TranscriptRoute {
  readonly name: "room/transcript";
  readonly path: string;
  readonly file: string;
  /** Where esc / ← go — the list this was opened from. */
  readonly back: Route;
}

/** Where the configured app can be. Plain routes are strings; a route with
 *  parameters is an object. `room/*` routes render inside the room layout
 *  (see routes/index.tsx for the table that maps each to its page). */
export type Route = "settings" | SettingsRoute | GlobalSettingsRoute | "you" | "rename-room" | "new-room" | "room/overview" | "room/messages" | "room/outbox" | "room/pulls" | "room/merges" | "room/projects" | "room/board" | TicketRoute | TranscriptsRoute | TranscriptRoute | AttachRoute | ReviewRoute | PeopleRoute | WaitingRoute | LogRoute;

export type RouteName = Route extends infer R ? (R extends string ? R : R extends { readonly name: infer N } ? N : never) : never;

export const routeName = (route: Route): RouteName => (typeof route === "string" ? route : route.name);

/** Where a page opened from anywhere goes back to: never to itself or its like. */
const aside = (from: Route): Route => (typeof from === "object" && (from.name === "room/waiting" || from.name === "room/log") ? from.back : from);

/** Constructors for the routes that carry parameters. */
export const to = {
  ticket: (ticketId: string, back?: TicketRoute | "room/pulls" | "room/merges" | "room/board"): Route => ({ name: "room/ticket", ticketId, ...(back ? { back } : {}) }),
  transcripts: (subject: string, back: Route): Route => ({ name: "room/transcripts", subject, back }),
  transcript: (path: string, file: string, back: Route): Route => ({ name: "room/transcript", path, file, back }),
  attach: (ticketId: string, back: Route): Route => ({ name: "room/attach", ticketId, back }),
  review: (ticketId: string, back: Route): Route => ({ name: "room/review", ticketId, back }),
  people: (back: Route): Route => ({ name: "room/people", back }),
  // opened from the page itself, it keeps where that one goes back to
  waiting: (back: Route): Route => ({ name: "room/waiting", back: aside(back) }),
  log: (back: Route): Route => ({ name: "room/log", back: aside(back) }),
  settings: (tab: SettingsTab): Route => ({ name: "settings", tab }),
  globalSettings: (back: Route, tab?: SettingsTab): Route => ({ name: "settings/global", back, ...(tab ? { tab } : {}) }),
} as const;

interface Router {
  route: Route;
  navigate: (to: Route) => void;
}

const RouterContext = createContext<Router | null>(null);

export function RouterProvider({ initial, children }: { initial: Route; children: ReactNode }) {
  const [route, setRoute] = useState<Route>(initial);
  return <RouterContext.Provider value={{ route, navigate: setRoute }}>{children}</RouterContext.Provider>;
}

export function useRouter(): Router {
  const context = useContext(RouterContext);
  if (!context) throw new Error("useRouter outside <RouterProvider>");
  return context;
}
