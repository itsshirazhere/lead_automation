import { randomUUID } from "node:crypto";
import { classifyError } from "../../core/errors/index.js";
import { logger } from "../logger.js";

export interface JobStatus {
  jobId: string;
  type: string;
  status: "running" | "done" | "error";
  progress: string;
  startedAt: string;
  finishedAt: string | null;
  error: { category: string; message: string; screenshotPath: string | null } | null;
}

let current: JobStatus | null = null;

export function getJobStatus(): JobStatus | null {
  return current;
}

/**
 * D15: at most one job runs at a time, matching D6's single persistent browser
 * session (there is structurally only one browser window). Starts the job in
 * the background and returns immediately — the caller (a tRPC mutation) never
 * blocks on job completion; the UI polls getJobStatus() instead.
 */
export function startJob(
  type: string,
  run: (jobId: string, setProgress: (p: string) => void) => Promise<void>,
): string {
  if (current && current.status === "running") {
    throw new Error(`A job is already running: ${current.type} (${current.jobId}). Wait for it to finish.`);
  }

  const jobId = randomUUID();
  current = {
    jobId,
    type,
    status: "running",
    progress: "starting…",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
  };

  const setProgress = (p: string) => {
    if (current?.jobId === jobId) current.progress = p;
  };

  run(jobId, setProgress)
    .then(() => {
      if (current?.jobId === jobId) {
        current.status = "done";
        current.finishedAt = new Date().toISOString();
      }
    })
    .catch((err: unknown) => {
      const classified = classifyError(err);
      logger.error({ jobId, type, err: classified }, "job failed");
      if (current?.jobId === jobId) {
        current.status = "error";
        current.finishedAt = new Date().toISOString();
        current.error = {
          category: classified.category,
          message: classified.message,
          screenshotPath: classified.screenshotPath,
        };
      }
    });

  return jobId;
}
