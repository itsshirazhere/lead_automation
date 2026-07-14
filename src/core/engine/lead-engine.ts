import type { ActionType } from "../entities/action.js";
import type { LeadExportDto } from "../entities/evaluation.js";
import type { Lead } from "../entities/lead.js";
import type { AIEvalPort } from "../ports/ai-eval-port.js";
import type { PlatformPort, SearchCriteria } from "../ports/platform-port.js";
import type { LeadWithRelations, StoragePort } from "../ports/storage-port.js";
import { classifyError } from "../errors/index.js";
import type { PolicyEngine } from "../policy/policy-engine.js";
import { assertTransition } from "./state-machine.js";

/**
 * Orchestrates the Lead lifecycle (D2). Knows nothing about LinkedIn, Prisma,
 * or Claude specifically — only the ports. This is the one place workflow
 * decisions are made; adapters never make them.
 */
export class LeadEngine {
  constructor(
    private readonly storage: StoragePort,
    private readonly policy: PolicyEngine,
  ) {}

  private async setStatus(lead: Lead, to: Lead["status"]): Promise<Lead> {
    assertTransition(lead.status, to);
    return this.storage.updateLeadStatus(lead.id, to);
  }

  /**
   * D2 note: DISCOVERED and COLLECTED are conceptually distinct states, but the
   * DB's Post row requires text + authorId (non-null FK) to exist at all — so in
   * practice, for a browser-driven adapter, "search" only yields lightweight
   * PostRefs and the first durable write is already-collected data. We record
   * both transitions (and both audit events) atomically rather than persisting
   * an impossible partial Post row.
   */
  async runDiscoverAndCollect(
    jobId: string,
    platform: PlatformPort,
    criteria: SearchCriteria,
  ): Promise<LeadWithRelations[]> {
    await platform.assertAuthenticated();

    const refs = await platform.search(criteria);
    const created: LeadWithRelations[] = [];

    for (const ref of refs) {
      const existing = await this.storage.findPostBySourceUrl(ref.sourceUrl);
      if (existing) continue; // dedup (D13) — already discovered in a prior run

      const authorInput = await platform.collectAuthor(ref);
      const author = await this.storage.upsertAuthor(authorInput);

      const postInput = await platform.collectPost(ref);
      const post = await this.storage.createPost({ ...postInput, authorId: author.id });

      const lead = await this.storage.createLead(post.id);
      await this.storage.appendAuditLog({
        leadId: lead.id,
        jobId,
        eventType: "DISCOVERED",
        detail: null,
      });

      await this.setStatus(lead, "COLLECTED");
      await this.storage.appendAuditLog({
        leadId: lead.id,
        jobId,
        eventType: "COLLECTED",
        detail: null,
      });

      const full = await this.storage.getLead(lead.id);
      if (full) created.push(full);
    }

    return created;
  }

  /** Export every COLLECTED lead as one batch for manual evaluation (D4). */
  async exportBatch(jobId: string, ai: AIEvalPort): Promise<{ exportedTo: string; batchId: string }> {
    const leads = await this.storage.listLeadsByStatus("COLLECTED");
    if (leads.length === 0) {
      throw new Error("No COLLECTED leads to export.");
    }

    const dtos: LeadExportDto[] = leads.map((lead) => ({
      leadId: lead.id,
      authorName: lead.author.name,
      authorHeadline: lead.author.headline,
      authorCompany: lead.author.company,
      postText: lead.post.text,
      postUrl: lead.post.sourceUrl,
    }));

    const { exportedTo } = await ai.exportLeads(dtos);
    const batch = await this.storage.createExportBatch(
      ai.promptVersion,
      leads.map((l) => l.id),
    );

    for (const lead of leads) {
      await this.setStatus(lead, "EXPORTED");
      await this.storage.appendAuditLog({
        leadId: lead.id,
        jobId,
        eventType: "EXPORTED",
        detail: { batchId: batch.id, promptVersion: ai.promptVersion },
      });
    }

    return { exportedTo, batchId: batch.id };
  }

  /**
   * Import Claude's evaluation results (D4), map each into a suggested action
   * per the policy gate (D7): AUTO-policy suggestions are marked APPROVED
   * immediately (no human review needed) but are only ever *performed* by a
   * later, explicit "execute" job (D15) — importing never itself drives the
   * browser. MANUAL-policy suggestions wait in ACTION_SUGGESTED for a human.
   */
  async importBatch(
    jobId: string,
    ai: AIEvalPort,
    batchId: string,
    sourceRef: string,
  ): Promise<void> {
    const results = await ai.importResults(sourceRef);

    for (const result of results) {
      const lead = await this.storage.getLead(result.leadId);
      if (!lead || lead.status !== "EXPORTED") continue; // skip stale/unknown ids

      const suggestedType: ActionType | null =
        result.suggestedAction === "NONE" ? null : result.suggestedAction;

      const evaluation = await this.storage.createEvaluation({
        leadId: lead.id,
        promptVersion: ai.promptVersion,
        score: result.score,
        reasoning: result.reasoning,
        suggestedActionType: suggestedType,
        confidence: result.confidence,
        rawResponse: result,
      });

      await this.setStatus(lead, "EVALUATED");
      await this.storage.appendAuditLog({
        leadId: lead.id,
        jobId,
        eventType: "IMPORTED",
        detail: { evaluationId: evaluation.id },
      });

      if (!suggestedType) {
        await this.setStatus(lead, "DONE");
        continue;
      }

      const policyDecision = this.policy.decide(suggestedType);
      const suggestedAction = await this.storage.createSuggestedAction({
        leadId: lead.id,
        evaluationId: evaluation.id,
        type: suggestedType,
        policyDecision,
        messageContent: null,
      });

      await this.setStatus(lead, "ACTION_SUGGESTED");
      await this.storage.appendAuditLog({
        leadId: lead.id,
        jobId,
        eventType: "ACTION_SUGGESTED",
        detail: { suggestedActionId: suggestedAction.id, type: suggestedType, policyDecision },
      });

      if (policyDecision === "AUTO") {
        await this.storage.updateSuggestedAction(suggestedAction.id, {
          status: "APPROVED",
          approvedAt: new Date(),
        });
        await this.setStatus(lead, "APPROVED");
        await this.storage.appendAuditLog({
          leadId: lead.id,
          jobId,
          eventType: "ACTION_APPROVED",
          detail: { suggestedActionId: suggestedAction.id, auto: true },
        });
      }
    }

    await this.storage.markExportBatchImported(batchId);
  }

  // approve/reject are quick DB-only operations, not long-running jobs — jobId is
  // just an optional correlation id for the audit log, not gated by the D15 job lock.
  async approveAction(jobId: string | null, suggestedActionId: string): Promise<void> {
    const action = await this.storage.getSuggestedAction(suggestedActionId);
    if (!action) throw new Error(`SuggestedAction ${suggestedActionId} not found`);
    const lead = await this.storage.getLead(action.leadId);
    if (!lead) throw new Error(`Lead ${action.leadId} not found`);

    await this.storage.updateSuggestedAction(action.id, {
      status: "APPROVED",
      approvedAt: new Date(),
    });
    await this.setStatus(lead, "APPROVED");
    await this.storage.appendAuditLog({
      leadId: lead.id,
      jobId,
      eventType: "ACTION_APPROVED",
      detail: { suggestedActionId: action.id, auto: false },
    });
  }

  async rejectAction(jobId: string | null, suggestedActionId: string): Promise<void> {
    const action = await this.storage.getSuggestedAction(suggestedActionId);
    if (!action) throw new Error(`SuggestedAction ${suggestedActionId} not found`);
    const lead = await this.storage.getLead(action.leadId);
    if (!lead) throw new Error(`Lead ${action.leadId} not found`);

    await this.storage.updateSuggestedAction(action.id, { status: "REJECTED" });
    await this.setStatus(lead, "REJECTED");
    await this.storage.appendAuditLog({
      leadId: lead.id,
      jobId,
      eventType: "ACTION_REJECTED",
      detail: { suggestedActionId: action.id },
    });
  }

  /**
   * Executes every APPROVED action, one at a time. Fail-fast (D12): the first
   * unrecoverable error aborts the run immediately and leaves the rest of the
   * queue untouched for a later retry, rather than pushing through.
   */
  async executeApprovedActions(jobId: string, platform: PlatformPort): Promise<void> {
    await platform.assertAuthenticated();

    const approved = await this.storage.listSuggestedActionsByStatus("APPROVED");

    for (const suggestedAction of approved) {
      const lead = await this.storage.getLead(suggestedAction.leadId);
      if (!lead) continue;

      try {
        const result = await platform.executeAction({
          suggestedActionId: suggestedAction.id,
          type: suggestedAction.type,
          authorProfileUrl: lead.author.profileUrl,
          postSourceUrl: lead.post.sourceUrl,
          messageContent: suggestedAction.messageContent,
        });

        await this.storage.updateSuggestedAction(suggestedAction.id, {
          status: "EXECUTED",
          executedAt: new Date(),
          result,
        });
        await this.setStatus(lead, "EXECUTED");
        await this.setStatus(lead, "DONE");
        await this.storage.appendAuditLog({
          leadId: lead.id,
          jobId,
          eventType: "ACTION_EXECUTED",
          detail: { suggestedActionId: suggestedAction.id, result },
        });
      } catch (err) {
        const classified = classifyError(err);

        await this.storage.updateSuggestedAction(suggestedAction.id, {
          status: "FAILED",
          result: { success: false, detail: classified.message },
        });
        await this.setStatus(lead, "FAILED");
        await this.storage.appendAuditLog({
          leadId: lead.id,
          jobId,
          eventType: "JOB_FAILED",
          detail: {
            category: classified.category,
            message: classified.message,
            screenshotPath: classified.screenshotPath,
          },
        });

        // Fail-fast: stop the run, leave remaining APPROVED actions for a later retry.
        throw classified;
      }
    }
  }
}
