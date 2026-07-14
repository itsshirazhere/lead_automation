import { useState } from "react";
import { trpc } from "../trpc.js";

export function Settings() {
  const utils = trpc.useContext();
  const keywords = trpc.keywords.list.useQuery("linkedin");
  const policy = trpc.policy.get.useQuery();
  const [newKeyword, setNewKeyword] = useState("");
  const [batchId, setBatchId] = useState("");
  const [sourceRef, setSourceRef] = useState("");

  const addKeyword = trpc.keywords.add.useMutation({
    onSuccess: () => {
      setNewKeyword("");
      utils.keywords.list.invalidate();
    },
  });
  const setActive = trpc.keywords.setActive.useMutation({
    onSuccess: () => utils.keywords.list.invalidate(),
  });
  const importBatch = trpc.jobs.importBatch.useMutation({
    onSuccess: () => {
      utils.leads.list.invalidate();
      utils.jobs.status.invalidate();
    },
  });

  return (
    <div>
      <h1>Settings</h1>

      <h2>Keywords (LinkedIn)</h2>
      <p className="muted">Search keywords, editable here (D10) — active ones are used by the next Discover run.</p>
      <ul className="keyword-list">
        {keywords.data?.map((k) => (
          <li key={k.id}>
            <label>
              <input
                type="checkbox"
                checked={k.active}
                onChange={(e) => setActive.mutate({ id: k.id, active: e.target.checked })}
              />
              {k.value}
            </label>
          </li>
        ))}
      </ul>
      <div className="inline-form">
        <input
          value={newKeyword}
          onChange={(e) => setNewKeyword(e.target.value)}
          placeholder="e.g. looking for a freelance developer"
        />
        <button
          disabled={!newKeyword.trim()}
          onClick={() => addKeyword.mutate({ platform: "linkedin", value: newKeyword.trim() })}
        >
          Add
        </button>
      </div>

      <h2>Approval policy (config/policy.json)</h2>
      <p className="muted">Edited by hand, not from the UI (D10) — shown here read-only.</p>
      <table className="table">
        <tbody>
          {policy.data &&
            Object.entries(policy.data).map(([type, decision]) => (
              <tr key={type}>
                <td>{type}</td>
                <td>{decision}</td>
              </tr>
            ))}
        </tbody>
      </table>

      <h2>Import evaluation results</h2>
      <p className="muted">
        After pasting Claude's JSON reply into a file, import it here with the batch id shown by the last
        "Export for Claude" run.
      </p>
      <div className="inline-form">
        <input value={batchId} onChange={(e) => setBatchId(e.target.value)} placeholder="batchId" />
        <input
          value={sourceRef}
          onChange={(e) => setSourceRef(e.target.value)}
          placeholder="path to the file with Claude's JSON reply"
        />
        <button
          disabled={!batchId || !sourceRef}
          onClick={() => importBatch.mutate({ batchId, sourceRef })}
        >
          Import
        </button>
      </div>
    </div>
  );
}
