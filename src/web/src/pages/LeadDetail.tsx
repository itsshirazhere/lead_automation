import { useParams } from "react-router-dom";
import { trpc } from "../trpc.js";

export function LeadDetail() {
  const { id } = useParams<{ id: string }>();
  const lead = trpc.leads.get.useQuery(id!, { enabled: !!id });
  const auditLog = trpc.leads.auditLog.useQuery(id!, { enabled: !!id });

  if (lead.isLoading) return <p>Loading…</p>;
  if (!lead.data) return <p>Lead not found.</p>;

  const { post, author, evaluations, suggestedActions } = lead.data;

  return (
    <div>
      <h1>{author.name}</h1>
      <p className="muted">{author.headline}</p>
      <p>
        Status: <span className={`status-badge status-${lead.data.status.toLowerCase()}`}>{lead.data.status}</span>
      </p>

      <h2>Post</h2>
      <p>{post.text}</p>
      <p>
        <a href={post.sourceUrl} target="_blank" rel="noreferrer">
          {post.sourceUrl}
        </a>
      </p>

      {evaluations.length > 0 && (
        <>
          <h2>Evaluations</h2>
          {evaluations.map((ev) => (
            <div key={ev.id} className="card">
              <p>
                Score: <strong>{ev.score}</strong> ({ev.confidence} confidence) — prompt {ev.promptVersion}
              </p>
              <p>{ev.reasoning}</p>
            </div>
          ))}
        </>
      )}

      {suggestedActions.length > 0 && (
        <>
          <h2>Suggested actions</h2>
          {suggestedActions.map((a) => (
            <div key={a.id} className="card">
              <p>
                {a.type} — {a.status} ({a.policyDecision})
              </p>
            </div>
          ))}
        </>
      )}

      <h2>History</h2>
      <ul className="timeline">
        {auditLog.data?.map((entry) => (
          <li key={entry.id}>
            <span className="muted">{new Date(entry.createdAt).toLocaleString()}</span> — {entry.eventType}
            {entry.detail && (
              <pre className="detail-json">{JSON.stringify(entry.detail, null, 2)}</pre>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
