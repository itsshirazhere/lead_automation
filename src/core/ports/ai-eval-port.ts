import type { EvaluationResultDto, LeadExportDto } from "../entities/evaluation.js";

/**
 * The contract for turning leads into an evaluation request and getting
 * structured results back (D4). ManualAIAdapter (JSON file export/import via
 * Claude Pro copy/paste) implements this today; a future ApiAIAdapter can
 * implement the same interface without the engine changing at all.
 */
export interface AIEvalPort {
  readonly promptVersion: string;

  /** Writes leads out in whatever form this adapter's evaluation source expects
   * (a file, for ManualAIAdapter) and returns a handle to it. */
  exportLeads(leads: LeadExportDto[]): Promise<{ exportedTo: string }>;

  /** Reads evaluation results back in. For ManualAIAdapter, sourceRef is a file path
   * you pasted Claude's JSON reply into. */
  importResults(sourceRef: string): Promise<EvaluationResultDto[]>;
}
