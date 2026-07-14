import { Link } from "react-router-dom";
import { trpc } from "../trpc.js";

export function Leads() {
  const leads = trpc.leads.list.useQuery();

  if (leads.isLoading) return <p>Loading…</p>;
  if (leads.error) return <p>Error: {leads.error.message}</p>;

  return (
    <div>
      <h1>Leads</h1>
      <table className="table">
        <thead>
          <tr>
            <th>Author</th>
            <th>Post</th>
            <th>Status</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {leads.data?.map((lead) => (
            <tr key={lead.id}>
              <td>{lead.author.name}</td>
              <td className="post-text-cell">{lead.post.text.slice(0, 120)}</td>
              <td>
                <span className={`status-badge status-${lead.status.toLowerCase()}`}>{lead.status}</span>
              </td>
              <td>
                <Link to={`/leads/${lead.id}`}>View</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {leads.data?.length === 0 && <p>No leads yet — run Discover.</p>}
    </div>
  );
}
