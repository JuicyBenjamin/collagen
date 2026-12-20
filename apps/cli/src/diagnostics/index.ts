import { Schema } from "effect";
import { Tool, Toolkit } from "effect/ai";
import type { Diagnostic } from "./registry";
import { attachFiles, fetchAttachments } from "./attachments";
import { jobsList, research, stopJob } from "./research";
import { selfReview } from "./selfReview";
import { reviewContext } from "./review";
import { tokenCost } from "./tokenCost";
import { listTranscripts, requestTranscripts, shareTranscripts } from "./transcripts";

export type { Diagnostic, DiagnosticContext, DiagnosticDeps } from "./registry";

/** Every diagnostic. Add one: write its file, list it here — the MCP server
 *  and the ticket page both pick it up. */
export const diagnostics: ReadonlyArray<Diagnostic<any>> = [requestTranscripts, shareTranscripts, listTranscripts, attachFiles, fetchAttachments, reviewContext, tokenCost, research, selfReview, jobsList, stopJob];

/** The agent-facing tool for a diagnostic. All of them say what they are. */
const toTool = (definition: Diagnostic<any>) =>
  Tool.make(definition.id, {
    description: `DIAGNOSTIC, only when the user asks for it: ${definition.summary}`,
    ...(definition.params ? { parameters: definition.params } : {}),
    success: Schema.String,
  });

export const DiagnosticToolkit = Toolkit.make(...diagnostics.map(toTool));
