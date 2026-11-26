import { useState } from "react";
import { dateTimeText } from "../../format";
import { Empty, Loading, PageHead, Panel, useApi } from "../../components/ui";

const ACTION = {
  ADMIN_CREDIT: ["Sent money", "up"],
  ADMIN_DEBIT: ["Took money back", "down"],
  SET_ACTIVE: ["Changed access", ""],
  APPROVE: ["Approved trader", "info"],
  UNAPPROVE: ["Removed approval", ""],
  CREATE_USER: ["Created account", "accent"],
  RESET_PASSWORD: ["Reset password", ""],
};

export default function Audit() {
  const { data, loading } = useApi("/admin/audit");
  const [query, setQuery] = useState("");
  const rows = (data || []).filter((r) => !query || r.detail.toLowerCase().includes(query.toLowerCase()) || r.action.toLowerCase().includes(query.toLowerCase()));
  return (
    <div className="page">
      <PageHead title="Audit log" subtitle="Every admin action, newest first. Entries cannot be edited.">
        <input placeholder="Filter by email or action" value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 260 }} aria-label="Filter" />
      </PageHead>
      <Panel flush>
        {loading && !data ? (
          <div style={{ padding: 16 }}>
            <Loading />
          </div>
        ) : rows.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="muted small nowrap">{dateTimeText(r.created_at)}</td>
                    <td>
                      <span className={`pill ${ACTION[r.action]?.[1] || ""}`}>{ACTION[r.action]?.[0] || r.action}</span>
                    </td>
                    <td>{r.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Nothing recorded yet" text="Money moves and account changes will be listed here." />
        )}
      </Panel>
    </div>
  );
}
