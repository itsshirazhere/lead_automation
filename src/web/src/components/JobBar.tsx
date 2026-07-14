import { trpc } from "../trpc.js";

/** D15: one job at a time. Polls status and disables triggers while a job runs. */
export function JobBar() {
  const utils = trpc.useContext();
  const status = trpc.jobs.status.useQuery(undefined, { refetchInterval: 1500 });

  const running = status.data?.status === "running";

  const invalidateAll = () => {
    utils.leads.list.invalidate();
    utils.approvals.listPending.invalidate();
    utils.jobs.status.invalidate();
  };

  const discover = trpc.jobs.discover.useMutation({ onSuccess: invalidateAll });
  const exportBatch = trpc.jobs.exportBatch.useMutation({ onSuccess: invalidateAll });
  const execute = trpc.jobs.executeApproved.useMutation({ onSuccess: invalidateAll });

  return (
    <div className="job-bar">
      <div className="job-bar-buttons">
        <button disabled={running} onClick={() => discover.mutate({ platform: "linkedin", maxResults: 15 })}>
          Discover
        </button>
        <button disabled={running} onClick={() => exportBatch.mutate()}>
          Export for Claude
        </button>
        <button disabled={running} onClick={() => execute.mutate({ platform: "linkedin" })}>
          Execute approved actions
        </button>
      </div>
      <div className="job-bar-status">
        {status.data ? (
          <>
            <strong>{status.data.type}</strong> — {status.data.status}
            {status.data.status === "running" && <> ({status.data.progress})</>}
            {status.data.status === "error" && status.data.error && (
              <div className="job-error">
                <strong>{status.data.error.category}</strong>: {status.data.error.message}
                {status.data.error.screenshotPath && (
                  <div className="job-error-screenshot">screenshot: {status.data.error.screenshotPath}</div>
                )}
              </div>
            )}
          </>
        ) : (
          <span>No job has run yet.</span>
        )}
      </div>
    </div>
  );
}
