import type {
  Author as AuthorRow,
  Post as PostRow,
  Lead as LeadRow,
  Evaluation as EvaluationRow,
  SuggestedAction as SuggestedActionRow,
  AuditLog as AuditLogRow,
  ExportBatch as ExportBatchRow,
  Keyword as KeywordRow,
} from "@prisma/client";
import type { AuditEventType, AuditLogEntry } from "../../core/entities/audit-log.js";
import type { Author, AuthorInput } from "../../core/entities/author.js";
import type { Evaluation } from "../../core/entities/evaluation.js";
import type { ExportBatch, ExportBatchStatus } from "../../core/entities/export-batch.js";
import type { Keyword } from "../../core/entities/keyword.js";
import type { Lead, LeadStatus } from "../../core/entities/lead.js";
import type { Post, PostInput } from "../../core/entities/post.js";
import type {
  ActionResult,
  ActionStatus,
  ActionType,
  SuggestedAction,
} from "../../core/entities/action.js";
import type { LeadWithRelations, StoragePort } from "../../core/ports/storage-port.js";
import { prisma } from "./prisma-client.js";

function toJson(value: unknown): string | null {
  return value === null || value === undefined ? null : JSON.stringify(value);
}

function fromJson<T>(value: string | null): T | null {
  return value === null ? null : (JSON.parse(value) as T);
}

function mapAuthor(row: AuthorRow): Author {
  return {
    id: row.id,
    platform: row.platform,
    profileUrl: row.profileUrl,
    name: row.name,
    headline: row.headline,
    company: row.company,
    raw: fromJson(row.raw),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapPost(row: PostRow): Post {
  return {
    id: row.id,
    platform: row.platform,
    sourceUrl: row.sourceUrl,
    authorId: row.authorId,
    text: row.text,
    postedAt: row.postedAt,
    collectedAt: row.collectedAt,
    raw: fromJson(row.raw),
    createdAt: row.createdAt,
  };
}

function mapLead(row: LeadRow): Lead {
  return {
    id: row.id,
    postId: row.postId,
    status: row.status as LeadStatus,
    exportBatchId: row.exportBatchId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapEvaluation(row: EvaluationRow): Evaluation {
  return {
    id: row.id,
    leadId: row.leadId,
    promptVersion: row.promptVersion,
    score: row.score,
    reasoning: row.reasoning,
    suggestedActionType: row.suggestedActionType as ActionType | null,
    confidence: row.confidence as "low" | "medium" | "high",
    rawResponse: fromJson(row.rawResponse),
    importedAt: row.importedAt,
  };
}

function mapSuggestedAction(row: SuggestedActionRow): SuggestedAction {
  return {
    id: row.id,
    leadId: row.leadId,
    evaluationId: row.evaluationId,
    type: row.type as ActionType,
    status: row.status as ActionStatus,
    policyDecision: row.policyDecision as "AUTO" | "MANUAL",
    messageContent: row.messageContent,
    approvedAt: row.approvedAt,
    executedAt: row.executedAt,
    result: fromJson<ActionResult>(row.result),
    createdAt: row.createdAt,
  };
}

function mapAuditLog(row: AuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    leadId: row.leadId,
    jobId: row.jobId,
    eventType: row.eventType as AuditEventType,
    detail: fromJson(row.detail),
    createdAt: row.createdAt,
  };
}

function mapExportBatch(row: ExportBatchRow): ExportBatch {
  return {
    id: row.id,
    promptVersion: row.promptVersion,
    status: row.status as ExportBatchStatus,
    exportedAt: row.exportedAt,
    importedAt: row.importedAt,
  };
}

function mapKeyword(row: KeywordRow): Keyword {
  return {
    id: row.id,
    platform: row.platform,
    value: row.value,
    active: row.active,
    createdAt: row.createdAt,
  };
}

const leadInclude = {
  post: { include: { author: true } },
  evaluations: true,
  suggestedActions: true,
} as const;

type LeadRowWithRelations = LeadRow & {
  post: PostRow & { author: AuthorRow };
  evaluations: EvaluationRow[];
  suggestedActions: SuggestedActionRow[];
};

function mapLeadWithRelations(row: LeadRowWithRelations): LeadWithRelations {
  return {
    ...mapLead(row),
    post: mapPost(row.post),
    author: mapAuthor(row.post.author),
    evaluations: row.evaluations.map(mapEvaluation),
    suggestedActions: row.suggestedActions.map(mapSuggestedAction),
  };
}

/** Prisma-backed implementation of StoragePort (D8). The engine only ever sees
 * StoragePort — no Prisma type escapes this file. */
export class PrismaStorage implements StoragePort {
  async findAuthorByProfileUrl(profileUrl: string): Promise<Author | null> {
    const row = await prisma.author.findUnique({ where: { profileUrl } });
    return row ? mapAuthor(row) : null;
  }

  async upsertAuthor(input: AuthorInput): Promise<Author> {
    const row = await prisma.author.upsert({
      where: { profileUrl: input.profileUrl },
      create: {
        platform: input.platform,
        profileUrl: input.profileUrl,
        name: input.name,
        headline: input.headline,
        company: input.company,
        raw: toJson(input.raw),
      },
      update: {
        name: input.name,
        headline: input.headline,
        company: input.company,
        raw: toJson(input.raw),
      },
    });
    return mapAuthor(row);
  }

  async findPostBySourceUrl(sourceUrl: string): Promise<Post | null> {
    const row = await prisma.post.findUnique({ where: { sourceUrl } });
    return row ? mapPost(row) : null;
  }

  async createPost(input: PostInput & { authorId: string }): Promise<Post> {
    const row = await prisma.post.create({
      data: {
        platform: input.platform,
        sourceUrl: input.sourceUrl,
        authorId: input.authorId,
        text: input.text,
        postedAt: input.postedAt,
        collectedAt: input.collectedAt,
        raw: toJson(input.raw),
      },
    });
    return mapPost(row);
  }

  async createLead(postId: string): Promise<Lead> {
    const row = await prisma.lead.create({ data: { postId, status: "DISCOVERED" } });
    return mapLead(row);
  }

  async getLead(id: string): Promise<LeadWithRelations | null> {
    const row = await prisma.lead.findUnique({ where: { id }, include: leadInclude });
    return row ? mapLeadWithRelations(row) : null;
  }

  async listLeadsByStatus(status: LeadStatus): Promise<LeadWithRelations[]> {
    const rows = await prisma.lead.findMany({
      where: { status },
      include: leadInclude,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapLeadWithRelations);
  }

  async listLeads(): Promise<LeadWithRelations[]> {
    const rows = await prisma.lead.findMany({
      include: leadInclude,
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapLeadWithRelations);
  }

  async updateLeadStatus(id: string, status: LeadStatus): Promise<Lead> {
    const row = await prisma.lead.update({ where: { id }, data: { status } });
    return mapLead(row);
  }

  async createExportBatch(promptVersion: string, leadIds: string[]): Promise<ExportBatch> {
    const batch = await prisma.exportBatch.create({ data: { promptVersion } });
    await prisma.lead.updateMany({
      where: { id: { in: leadIds } },
      data: { exportBatchId: batch.id },
    });
    return mapExportBatch(batch);
  }

  async markExportBatchImported(id: string): Promise<ExportBatch> {
    const row = await prisma.exportBatch.update({
      where: { id },
      data: { status: "IMPORTED", importedAt: new Date() },
    });
    return mapExportBatch(row);
  }

  async createEvaluation(input: {
    leadId: string;
    promptVersion: string;
    score: number;
    reasoning: string;
    suggestedActionType: ActionType | null;
    confidence: "low" | "medium" | "high";
    rawResponse: unknown;
  }): Promise<Evaluation> {
    const row = await prisma.evaluation.create({
      data: {
        leadId: input.leadId,
        promptVersion: input.promptVersion,
        score: input.score,
        reasoning: input.reasoning,
        suggestedActionType: input.suggestedActionType,
        confidence: input.confidence,
        rawResponse: JSON.stringify(input.rawResponse),
      },
    });
    return mapEvaluation(row);
  }

  async createSuggestedAction(input: {
    leadId: string;
    evaluationId: string;
    type: ActionType;
    policyDecision: "AUTO" | "MANUAL";
    messageContent: string | null;
  }): Promise<SuggestedAction> {
    const row = await prisma.suggestedAction.create({
      data: {
        leadId: input.leadId,
        evaluationId: input.evaluationId,
        type: input.type,
        policyDecision: input.policyDecision,
        messageContent: input.messageContent,
      },
    });
    return mapSuggestedAction(row);
  }

  async getSuggestedAction(id: string): Promise<SuggestedAction | null> {
    const row = await prisma.suggestedAction.findUnique({ where: { id } });
    return row ? mapSuggestedAction(row) : null;
  }

  async listSuggestedActionsByStatus(status: ActionStatus): Promise<SuggestedAction[]> {
    const rows = await prisma.suggestedAction.findMany({
      where: { status },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(mapSuggestedAction);
  }

  async updateSuggestedAction(
    id: string,
    patch: Partial<Pick<SuggestedAction, "status" | "approvedAt" | "executedAt" | "result">>,
  ): Promise<SuggestedAction> {
    const row = await prisma.suggestedAction.update({
      where: { id },
      data: {
        ...(patch.status !== undefined && { status: patch.status }),
        ...(patch.approvedAt !== undefined && { approvedAt: patch.approvedAt }),
        ...(patch.executedAt !== undefined && { executedAt: patch.executedAt }),
        ...(patch.result !== undefined && { result: toJson(patch.result) }),
      },
    });
    return mapSuggestedAction(row);
  }

  async appendAuditLog(entry: {
    leadId: string | null;
    jobId: string | null;
    eventType: AuditEventType;
    detail: unknown;
  }): Promise<AuditLogEntry> {
    const row = await prisma.auditLog.create({
      data: {
        leadId: entry.leadId,
        jobId: entry.jobId,
        eventType: entry.eventType,
        detail: toJson(entry.detail),
      },
    });
    return mapAuditLog(row);
  }

  async listAuditLogForLead(leadId: string): Promise<AuditLogEntry[]> {
    const rows = await prisma.auditLog.findMany({
      where: { leadId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(mapAuditLog);
  }

  async listAuditLogForJob(jobId: string): Promise<AuditLogEntry[]> {
    const rows = await prisma.auditLog.findMany({
      where: { jobId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(mapAuditLog);
  }

  async listKeywords(platform: string): Promise<Keyword[]> {
    const rows = await prisma.keyword.findMany({ where: { platform }, orderBy: { createdAt: "asc" } });
    return rows.map(mapKeyword);
  }

  async addKeyword(platform: string, value: string): Promise<Keyword> {
    const row = await prisma.keyword.create({ data: { platform, value } });
    return mapKeyword(row);
  }

  async setKeywordActive(id: string, active: boolean): Promise<Keyword> {
    const row = await prisma.keyword.update({ where: { id }, data: { active } });
    return mapKeyword(row);
  }
}
