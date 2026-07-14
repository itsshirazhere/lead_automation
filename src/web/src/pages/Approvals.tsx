import { trpc } from "../trpc.js";

export function Approvals() {
  const utils = trpc.useContext();
  const pending = trpc.approvals.listPending.useQuery();
  const approve = trpc.approvals.approve.useMutation({
    onSuccess: () => utils.approvals.listPending.invalidate(),
  });
  const reject = trpc.approvals.reject.useMutation({
    onSuccess: () => utils.approvals.listPending.invalidate(),
  });

  if (pending.isLoading) return <p>Loading…</p>;

  return (
    <div>
      <h1>Approval queue</h1>
      {pending.data?.length === 0 && <p>Nothing pending approval.</p>}
      {pending.data?.map((action) => (
        <div key={action.id} className="card">
          <p>
            <strong>{action.type}</strong> — lead {action.leadId}
          </p>
          <button onClick={() => approve.mutate({ suggestedActionId: action.id })}>Approve</button>
          <button onClick={() => reject.mutate({ suggestedActionId: action.id })}>Reject</button>
        </div>
      ))}
    </div>
  );
}
