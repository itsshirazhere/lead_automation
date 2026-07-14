import { z } from "zod";
import { aiAdapter, engine, getPlatform, policy, storage } from "../dependencies.js";
import { getJobStatus, startJob } from "../jobs/job-runner.js";
import { publicProcedure, router } from "./trpc.js";

const leadsRouter = router({
  list: publicProcedure.query(() => storage.listLeads()),
  get: publicProcedure.input(z.string()).query(({ input }) => storage.getLead(input)),
  auditLog: publicProcedure.input(z.string()).query(({ input }) => storage.listAuditLogForLead(input)),
});

const approvalsRouter = router({
  listPending: publicProcedure.query(() => storage.listSuggestedActionsByStatus("PENDING_APPROVAL")),
  approve: publicProcedure
    .input(z.object({ suggestedActionId: z.string() }))
    .mutation(({ input }) => engine.approveAction(null, input.suggestedActionId)),
  reject: publicProcedure
    .input(z.object({ suggestedActionId: z.string() }))
    .mutation(({ input }) => engine.rejectAction(null, input.suggestedActionId)),
});

const keywordsRouter = router({
  list: publicProcedure
    .input(z.string().default("linkedin"))
    .query(({ input }) => storage.listKeywords(input)),
  add: publicProcedure
    .input(z.object({ platform: z.string().default("linkedin"), value: z.string().min(1) }))
    .mutation(({ input }) => storage.addKeyword(input.platform, input.value)),
  setActive: publicProcedure
    .input(z.object({ id: z.string(), active: z.boolean() }))
    .mutation(({ input }) => storage.setKeywordActive(input.id, input.active)),
});

const policyRouter = router({
  get: publicProcedure.query(() => policy.getAll()),
});

const jobsRouter = router({
  status: publicProcedure.query(() => getJobStatus()),

  discover: publicProcedure
    .input(z.object({ platform: z.string().default("linkedin"), maxResults: z.number().int().min(1).max(50).default(15) }))
    .mutation(({ input }) => {
      const platformAdapter = getPlatform(input.platform);
      return startJob("discover", async (jobId, setProgress) => {
        setProgress("searching…");
        const activeKeywords = (await storage.listKeywords(input.platform))
          .filter((k) => k.active)
          .map((k) => k.value);
        await engine.runDiscoverAndCollect(jobId, platformAdapter, {
          keywords: activeKeywords,
          maxResults: input.maxResults,
        });
        setProgress("done");
      });
    }),

  exportBatch: publicProcedure.mutation(() =>
    startJob("export", async (jobId, setProgress) => {
      setProgress("exporting…");
      const result = await engine.exportBatch(jobId, aiAdapter);
      setProgress(`done — ${result.exportedTo} (batchId: ${result.batchId})`);
    }),
  ),

  importBatch: publicProcedure
    .input(z.object({ batchId: z.string(), sourceRef: z.string() }))
    .mutation(({ input }) =>
      startJob("import", async (jobId, setProgress) => {
        setProgress("importing…");
        await engine.importBatch(jobId, aiAdapter, input.batchId, input.sourceRef);
        setProgress("done");
      }),
    ),

  executeApproved: publicProcedure
    .input(z.object({ platform: z.string().default("linkedin") }))
    .mutation(({ input }) => {
      const platformAdapter = getPlatform(input.platform);
      return startJob("execute", async (jobId, setProgress) => {
        setProgress("executing approved actions…");
        await engine.executeApprovedActions(jobId, platformAdapter);
        setProgress("done");
      });
    }),
});

export const appRouter = router({
  leads: leadsRouter,
  approvals: approvalsRouter,
  keywords: keywordsRouter,
  policy: policyRouter,
  jobs: jobsRouter,
});

export type AppRouter = typeof appRouter;
