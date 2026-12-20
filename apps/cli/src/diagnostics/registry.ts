import type { Effect, Schema } from "effect";
import type { Route } from "../app/router";
import type { Attachments } from "../services/Attachments";
import type { Canvases } from "../services/Canvases";
import type { Rooms } from "../services/Rooms";
import type { Transcripts } from "../services/Transcripts";
import type { Harnesses } from "../services/Harness";
import type { Jobs } from "../services/Jobs";
import type { SelfReview } from "../services/SelfReview";
import type { LocalState } from "@collagen/p2p";

/** What a diagnostic may use. Passed in, not pulled from context, so a
 *  diagnostic is a plain object both surfaces (TUI, MCP) can run the same way. */
export interface DiagnosticDeps {
  readonly rooms: Rooms["Service"];
  readonly transcripts: Transcripts["Service"];
  readonly attachments: Attachments["Service"];
  /** The harnesses in use (services/Harness): whatever reads a harness's own files goes through them. */
  readonly harnesses: Harnesses["Service"];
  /** The jobs collagen runs the person's AI for. */
  readonly jobs: Jobs["Service"];
  /** Self-reviews of the person's own reviews, run as jobs. */
  readonly selfReview: SelfReview["Service"];
  /** The room's canvases: what tickets were drawn on. */
  readonly canvases: Canvases["Service"];
  /** The person's local state, as it is now. */
  readonly state: Effect.Effect<LocalState>;
  /** Whose machine this runs on (pubkey) — a diagnostic that behaves
   *  differently for a ticket's author and for a reader needs to know. */
  readonly me: string;
  /** The person's agent has started on a review ticket: its page opens in
   *  their browser if their setting says so. Says what happened, or null.
   *  Absent where no browser is the person's (the TUI's own runs). */
  readonly reviewStarted?: (ticketId: string) => Effect.Effect<string | null>;
  /** Each tool collagen serves its agents, by the size of its description
   *  and schema. Absent where no MCP server is (the TUI's own runs). */
  readonly toolDefinitions?: ReadonlyArray<{ readonly name: string; readonly chars: number }>;
}

/** Where the person (or agent) is when they run it. */
export interface DiagnosticContext {
  readonly roomId: string;
  readonly ticketId?: string;
}

/** One diagnostic. The MCP server makes a tool of it (id, summary, params);
 *  the ticket page lists it when `fromContext` can fill its params from where
 *  the person is. `run` returns the text both of them show. */
export interface Diagnostic<P = unknown> {
  readonly id: string;
  readonly title: string;
  /** The tool description — say plainly what leaves the machine, if anything. */
  readonly summary: string;
  /** The agent's parameters; omit when there are none. */
  readonly params?: Schema.Struct<Schema.Struct.Fields>;
  /** Params from the TUI context, or null when it doesn't apply there. */
  readonly fromContext: (ctx: DiagnosticContext) => P | null;
  readonly run: (params: P, ctx: DiagnosticContext, deps: DiagnosticDeps) => Effect.Effect<string>;
  /** In the TUI, some diagnostics are a page rather than a line of text:
   *  given, enter navigates there instead of running. The agent still gets
   *  `run`. */
  readonly open?: (ctx: DiagnosticContext, back: Route) => Route;
}

export const diagnostic = <P>(definition: Diagnostic<P>): Diagnostic<P> => definition;
