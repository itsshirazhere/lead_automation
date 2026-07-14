import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { EvaluationResultDto, LeadExportDto } from "../../core/entities/evaluation.js";
import { ACTION_TYPES } from "../../core/entities/action.js";
import type { AIEvalPort } from "../../core/ports/ai-eval-port.js";

const EXPORT_DIR = path.join(process.cwd(), "exports");

// Bump this — and add prompts/lead-evaluation.v<N>.md — whenever the evaluation
// prompt changes (D4). Every Evaluation record stores whatever value was current
// at export time, so past scores stay interpretable even after this changes.
const CURRENT_PROMPT_VERSION = "v1";

const evaluationResultSchema = z.object({
  leadId: z.string(),
  score: z.number().int().min(1).max(10),
  reasoning: z.string(),
  suggestedAction: z.enum([...ACTION_TYPES, "NONE"]),
  confidence: z.enum(["low", "medium", "high"]),
});

const importSchema = z.array(evaluationResultSchema);

/**
 * D4's ManualAIAdapter: exports a batch as a JSON file for you to paste into
 * Claude Pro alongside prompts/lead-evaluation.<version>.md, and imports
 * Claude's JSON reply back in from a file you paste it into. No AI API call —
 * this adapter never talks to the network at all. A future ApiAIAdapter
 * implements the same AIEvalPort and the engine doesn't change.
 */
class ManualAIAdapter implements AIEvalPort {
  readonly promptVersion = CURRENT_PROMPT_VERSION;

  async exportLeads(leads: LeadExportDto[]): Promise<{ exportedTo: string }> {
    mkdirSync(EXPORT_DIR, { recursive: true });
    const filename = `export-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
    const filePath = path.join(EXPORT_DIR, filename);
    writeFileSync(filePath, JSON.stringify(leads, null, 2), "utf-8");
    return { exportedTo: filePath };
  }

  async importResults(sourceRef: string): Promise<EvaluationResultDto[]> {
    const raw = JSON.parse(readFileSync(sourceRef, "utf-8"));
    const parsed = importSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(
        `Import file ${sourceRef} does not match the expected evaluation contract: ${parsed.error.message}`,
      );
    }
    return parsed.data;
  }
}

export const manualAIAdapter = new ManualAIAdapter();
