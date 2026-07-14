import type { AuditEventType, AuditLogEntry } from "../entities/audit-log.js";
import type { Author, AuthorInput } from "../entities/author.js";
import type { Evaluation } from "../entities/evaluation.js";
import type { ExportBatch } from "../entities/export-batch.js";
import type { Keyword } from "../entities/keyword.js";
import type { Lead, LeadStatus } from "../entities/lead.js";
import type { Post, PostInput } from "../entities/post.js";
import type { ActionStatus, ActionType, SuggestedAction } from "../entities/action.js";

export interface LeadWithRelations extends Lead {
  post: Post;
  author: Author;
  evaluations: Evaluation[];
  suggestedActions: SuggestedAction[];
}

/**
 * Repository contract the engine depends on (D8). src/adapters/storage
 * implements this with Prisma; the engine never imports Prisma directly.
 */
export interface StoragePort {
  // Author / Post — dedup keys per D3/D13
  findAuthorByProfileUrl(profileUrl: string): Promise<Author | null>;
  upsertAuthor(input: AuthorInput): Promise<Author>;
  findPostBySourceUrl(sourceUrl: string): Promise<Post | null>;
  createPost(input: PostInput & { authorId: string }): Promise<Post>;

  // Lead lifecycle
  createLead(postId: string): Promise<Lead>;
  getLead(id: string): Promise<LeadWithRelations | null>;
  listLeadsByStatus(status: LeadStatus): Promise<LeadWithRelations[]>;
  listLeads(): Promise<LeadWithRelations[]>;
  updateLeadStatus(id: string, status: LeadStatus): Promise<Lead>;

  // Export/import round-trip (D4)
  createExportBatch(promptVersion: string, leadIds: string[]): Promise<ExportBatch>;
  markExportBatchImported(id: string): Promise<ExportBatch>;

  // Evaluation + suggested actions
  createEvaluation(input: {
    leadId: string;
    promptVersion: string;
    score: number;
    reasoning: string;
    suggestedActionType: ActionType | null;
    confidence: "low" | "medium" | "high";
    rawResponse: unknown;
  }): Promise<Evaluation>;

  createSuggestedAction(input: {
    leadId: string;
    evaluationId: string;
    type: ActionType;
    policyDecision: "AUTO" | "MANUAL";
    messageContent: string | null;
  }): Promise<SuggestedAction>;

  getSuggestedAction(id: string): Promise<SuggestedAction | null>;
  listSuggestedActionsByStatus(status: ActionStatus): Promise<SuggestedAction[]>;
  updateSuggestedAction(
    id: string,
    patch: Partial<
      Pick<SuggestedAction, "status" | "approvedAt" | "executedAt" | "result">
    >,
  ): Promise<SuggestedAction>;

  // Audit trail (D11)
  appendAuditLog(entry: {
    leadId: string | null;
    jobId: string | null;
    eventType: AuditEventType;
    detail: unknown;
  }): Promise<AuditLogEntry>;
  listAuditLogForLead(leadId: string): Promise<AuditLogEntry[]>;
  listAuditLogForJob(jobId: string): Promise<AuditLogEntry[]>;

  // Config data stored in DB (D10)
  listKeywords(platform: string): Promise<Keyword[]>;
  addKeyword(platform: string, value: string): Promise<Keyword>;
  setKeywordActive(id: string, active: boolean): Promise<Keyword>;
}
