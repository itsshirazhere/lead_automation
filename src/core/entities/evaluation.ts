import type { ActionType } from "./action.js";

export interface Evaluation {
  id: string;
  leadId: string;
  promptVersion: string;
  score: number;
  reasoning: string;
  suggestedActionType: ActionType | null;
  confidence: "low" | "medium" | "high";
  rawResponse: unknown;
  importedAt: Date;
}

/** One entry of the JSON array Claude returns — the AI evaluation contract (D4). */
export interface EvaluationResultDto {
  leadId: string;
  score: number;
  reasoning: string;
  suggestedAction: ActionType | "NONE";
  confidence: "low" | "medium" | "high";
}

/** One entry of the JSON array exported for Claude to evaluate (D4). */
export interface LeadExportDto {
  leadId: string;
  authorName: string;
  authorHeadline: string | null;
  authorCompany: string | null;
  postText: string;
  postUrl: string;
}
