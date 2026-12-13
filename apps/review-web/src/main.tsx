import { render } from "@solidjs/web";
import { lazy, Loading } from "solid-js";
import { createThemeBaseCss, createThemeRule } from "@tanstack/highlight/theme";
import { githubLightTheme } from "@tanstack/highlight/themes/github-light";
import { oneDarkProTheme } from "@tanstack/highlight/themes/one-dark-pro";
import { App } from "./App";
import { MergesApp, mergesPlace, MergesRoom } from "./Merges";
import { PullsApp, pullsPlace, PullsRoom } from "./Pulls";
import { Investigation, investigationPlace } from "./components/Investigation";
import { Audit, auditPlace } from "./components/Audit";
import { BoardApp, boardPlace } from "./components/Board";
import { startHandoff } from "./handoff";
import { settingsNow } from "./settingsNow";
import { themeNow } from "./themeNow";
import { place } from "./place";
import "./themes.css";
import "./styles.css";

// Token colours from TanStack Highlight's themes: GitHub Light, One Dark Pro
// when the page is dark — the theme chosen says which (data-scheme, theme.ts),
// or, with none, the system. CSS only — the markup is the same in both.
const theme = document.createElement("style");
theme.textContent = [
  createThemeBaseCss(),
  createThemeRule(":root", githubLightTheme),
  `@media (prefers-color-scheme: dark) {\n${createThemeRule(":root:not([data-scheme])", oneDarkProTheme)}\n}`,
  createThemeRule(':root[data-scheme="dark"]', oneDarkProTheme),
].join("\n");
document.head.append(theme);
// every page wears the theme chosen, and follows it as it changes
themeNow.start();

// one document for every page, under its room: /room/<room>/ticket/<ticket>
// (the review or the investigation page, by the ticket's kind), /room/<room>/audit,
// /room/<room>/merges/<project>, the room's /room/<room>/merges, which goes on
// to a project's — the same for /room/<room>/pulls — and its board, /room/<room>/board — what it is, collagen
// wrote into it (place.ts)
const merges = mergesPlace;
const pulls = pullsPlace;
const investigation = investigationPlace;
const audit = auditPlace;
const board = boardPlace;
// the canvas page alone brings Yjs and ui-sdk's look: loaded only there
const CanvasApp = lazy(() => import("./components/Canvas").then((module) => ({ default: module.CanvasApp })));
const canvas = place?.page === "canvas" ? place : null;
if (merges === null && pulls === null && investigation === null && audit === null && board === null && canvas === null) {
  startHandoff();
  settingsNow.start();
}
render(
  () =>
    canvas !== null ? (
      <Loading>
        <CanvasApp place={canvas} />
      </Loading>
    ) : place?.page === "ticket" ? (
      <p class="failed">A {place.kind} has no page yet.</p>
    ) : investigation !== null ? (
      <Investigation ticketId={investigation} />
    ) : audit !== null ? (
      <Audit roomId={audit} />
    ) : board !== null ? (
      <BoardApp roomShort={board} />
    ) : pulls !== null ? (
      pulls.project === null ? (
        <PullsRoom roomId={pulls.room} />
      ) : (
        <PullsApp roomId={pulls.room} project={pulls.project} />
      )
    ) : merges === null ? (
      <App />
    ) : merges.project === null ? (
      <MergesRoom roomId={merges.room} />
    ) : (
      <MergesApp roomId={merges.room} project={merges.project} />
    ),
  document.getElementById("root")!,
);
