// Admin: every account, approve traders, send or take back virtual money, create accounts.

import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Coins, Search, UserPlus } from "lucide-react";
import { api } from "../../api";
import { useLive } from "../../live";
import { ago, compactMoney, money, percent, tone } from "../../format";
import { Drawer, Empty, ErrorNote, Loading, PageHead, Panel, RoleBadge, Tabs, useApi } from "../../components/ui";

function MoneyDrawer({ users, selected, onClose, onDone }) {
  const { notify } = useLive();
  const [form, setForm] = useState({ kind: "CREDIT", amount: 100000, note: "", all: selected.length === 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const names = users.filter((u) => selected.includes(u.id)).map((u) => u.name);
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await api("/admin/wallet", {
        method: "POST",
        body: { kind: form.kind, amount: Number(form.amount), note: form.note, user_ids: form.all ? [] : selected, all_students: form.all },
      });
      notify(`${form.kind === "CREDIT" ? "Sent" : "Took back"} ${money(form.amount)} ${form.kind === "CREDIT" ? "to" : "from"} ${result.students} student${result.students > 1 ? "s" : ""}`, "order");
      onDone();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Drawer title="Virtual money" onClose={onClose}>
      <form className="stack" onSubmit={send}>
        <Tabs value={form.kind} onChange={(kind) => setForm({ ...form, kind })} options={[["CREDIT", "Send money"], ["DEBIT", "Take back"]]} />
        <label className="field">
          Amount (₹)
          <input type="number" min="1" step="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
        </label>
        <div className="row wrap" style={{ gap: 6 }}>
          {[25000, 50000, 100000, 500000].map((v) => (
            <button type="button" key={v} className="sm" onClick={() => setForm({ ...form, amount: v })}>
              {compactMoney(v)}
            </button>
          ))}
        </div>
        <label className="field">
          Note <span className="hint">Shown in the student's wallet</span>
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} placeholder="Semester practice money" />
        </label>
        <div className="stack tight">
          <label className="check">
            <input type="radio" checked={form.all} onChange={() => setForm({ ...form, all: true })} /> All active students
          </label>
          <label className="check">
            <input type="radio" checked={!form.all} disabled={!selected.length} onChange={() => setForm({ ...form, all: false })} />
            Selected students {selected.length ? `(${selected.length})` : "(tick students in the table first)"}
          </label>
          {!form.all && names.length > 0 && <p className="muted small">{names.join(", ")}</p>}
        </div>
        <ErrorNote error={error} />
        <button className="primary" disabled={busy}>
          {busy ? "Working…" : form.kind === "CREDIT" ? "Send money" : "Take money back"}
        </button>
        <p className="faint small">Every money move is written to the wallet ledger and the audit log.</p>
      </form>
    </Drawer>
  );
}

// Read pasted lines "Name, email, password" (password optional) into rows
function parseList(text) {
  const rows = [];
  const problems = [];
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line, i) => {
      const parts = line.split(/[,\t;]/).map((p) => p.trim());
      if (i === 0 && /email/i.test(line)) return; // header row
      const [name, email, password] = parts;
      if (!name || !email || !email.includes("@")) problems.push(`Line ${i + 1}: needs a name and an email`);
      else if (password && password.length < 6) problems.push(`Line ${i + 1}: password must have at least 6 characters`);
      else rows.push(password ? { name, email, password } : { name, email });
    });
  return { rows, problems };
}

function downloadLogins(created) {
  const lines = ["name,email,password,role", ...created.map((c) => [c.name, c.email, c.password, c.role].join(","))];
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  link.download = "nanoex-new-accounts.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function CreateDrawer({ onClose, onDone }) {
  const [mode, setMode] = useState("one");
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "STUDENT", starting_cash: 100000 });
  const [list, setList] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const set = (patch) => setForm({ ...form, ...patch });
  const cash = form.role === "STUDENT" ? Number(form.starting_cash) || 0 : 0;
  const parsed = parseList(list);

  async function create(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "one") {
        const made = await api("/admin/users", { method: "POST", body: { ...form, starting_cash: cash } });
        setResult({ created: [{ ...made, password: form.password }], skipped: [] });
      } else {
        if (parsed.problems.length) throw new Error(parsed.problems[0]);
        if (!parsed.rows.length) throw new Error("Paste at least one line: Name, email");
        setResult(await api("/admin/users/bulk", { method: "POST", body: { role: form.role, starting_cash: cash, rows: parsed.rows } }));
      }
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (result)
    return (
      <Drawer title="Accounts created" onClose={onClose}>
        <div className="stack">
          <div className="notice ok">
            {result.created.length} account{result.created.length === 1 ? "" : "s"} created
            {cash ? ` with ${money(cash)} each` : ""}.
          </div>
          <p className="muted small">Share these logins privately. Passwords are shown only now; each person can change theirs in Settings.</p>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Password</th>
                </tr>
              </thead>
              <tbody>
                {result.created.map((c) => (
                  <tr key={c.email}>
                    <td>{c.name}</td>
                    <td className="small">{c.email}</td>
                    <td className="num small">{c.password}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.skipped.length > 0 && (
            <div className="notice error small">
              Skipped: {result.skipped.map((s) => `${s.email} (${s.reason.toLowerCase()})`).join(", ")}
            </div>
          )}
          <button className="primary" onClick={() => downloadLogins(result.created)}>
            Download logins (CSV)
          </button>
          <button onClick={() => { setResult(null); setList(""); set({ name: "", email: "", password: "" }); }}>Create more</button>
        </div>
      </Drawer>
    );

  return (
    <Drawer title="Create accounts" onClose={onClose}>
      <form className="stack" onSubmit={create}>
        <p className="muted small">Only you can create accounts. Students and traders cannot sign up by themselves.</p>
        <Tabs value={form.role} onChange={(role) => set({ role })} options={[["STUDENT", "Student"], ["TRADER", "Trader"]]} />
        <Tabs small value={mode} onChange={setMode} options={[["one", "One account"], ["many", "Paste a list"]]} />
        {mode === "one" ? (
          <>
            <label className="field">
              Full name
              <input value={form.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} />
            </label>
            <label className="field">
              Email
              <input type="email" value={form.email} onChange={(e) => set({ email: e.target.value })} required />
            </label>
            <label className="field">
              Temporary password <span className="hint">At least 6 characters</span>
              <div className="row">
                <input value={form.password} onChange={(e) => set({ password: e.target.value })} required minLength={6} />
                <button type="button" className="sm" onClick={() => set({ password: Math.random().toString(36).slice(2, 6) + "-" + Math.floor(1000 + Math.random() * 9000) })}>
                  Make one
                </button>
              </div>
            </label>
          </>
        ) : (
          <label className="field">
            One person per line: name, email, password <span className="hint">Leave the password out and NanoEX makes one</span>
            <textarea
              rows={8}
              value={list}
              onChange={(e) => setList(e.target.value)}
              placeholder={"Aarav Mehta, aarav@college.edu\nDiya Singh, diya@college.edu, Diya@2026"}
              style={{ fontVariantNumeric: "normal" }}
            />
            {list.trim() && (
              <span className={parsed.problems.length ? "down" : "muted"}>
                {parsed.problems.length ? parsed.problems[0] : `${parsed.rows.length} ${form.role === "STUDENT" ? "students" : "traders"} ready`}
              </span>
            )}
          </label>
        )}
        {form.role === "STUDENT" && (
          <label className="field">
            Starting money for {mode === "one" ? "this student" : "each student"} (₹)
            <input type="number" min="0" value={form.starting_cash} onChange={(e) => set({ starting_cash: e.target.value })} />
          </label>
        )}
        <ErrorNote error={error} />
        <button className="primary" disabled={busy}>
          {busy ? "Creating…" : mode === "one" ? "Create account" : `Create ${parsed.rows.length || ""} accounts`}
        </button>
      </form>
    </Drawer>
  );
}

export default function Users() {
  const [params, setParams] = useSearchParams();
  const { data, loading, reload } = useApi("/admin/users");
  const [filter, setFilter] = useState(params.get("filter") || "all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [drawer, setDrawer] = useState(params.get("action") || "");
  const [error, setError] = useState("");
  useEffect(() => {
    if (params.get("action")) setParams({}, { replace: true });
  }, [params, setParams]);

  const users = useMemo(() => data || [], [data]);
  const pendingCount = users.filter((u) => u.role === "TRADER" && !u.is_approved).length;
  let rows = users;
  if (filter === "STUDENT" || filter === "TRADER") rows = rows.filter((u) => u.role === filter);
  if (filter === "pending") rows = rows.filter((u) => u.role === "TRADER" && !u.is_approved);
  if (filter === "disabled") rows = rows.filter((u) => !u.is_active);
  if (query) {
    const q = query.toLowerCase();
    rows = rows.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  }
  const students = rows.filter((u) => u.role === "STUDENT");
  const allChecked = students.length > 0 && students.every((u) => selected.includes(u.id));

  async function act(path, body) {
    setError("");
    try {
      await api(path, { method: "PATCH", body });
      reload();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="page">
      <PageHead title="Users" subtitle="Create student and trader accounts, fund students and manage access.">
        <button onClick={() => setDrawer("create")}>
          <UserPlus size={16} /> Create accounts
        </button>
        <button className="primary" onClick={() => setDrawer("fund")}>
          <Coins size={16} /> Send money {selected.length ? `to ${selected.length}` : ""}
        </button>
      </PageHead>
      <Panel flush>
        <div className="row between wrap" style={{ padding: "14px 16px 6px" }}>
          <Tabs
            small
            value={filter}
            onChange={setFilter}
            options={[
              ["all", "All"],
              ["STUDENT", "Students"],
              ["TRADER", "Traders"],
              ...(pendingCount ? [["pending", `Waiting approval ${pendingCount}`]] : []),
              ["disabled", "Disabled"],
            ]}
          />
          <div className="input-suffix" style={{ width: 260 }}>
            <input placeholder="Search name or email" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search users" />
            <span>
              <Search size={14} />
            </span>
          </div>
        </div>
        <div style={{ padding: "0 16px" }}>
          <ErrorNote error={error} />
        </div>
        {loading && !data ? (
          <div style={{ padding: 16 }}>
            <Loading />
          </div>
        ) : rows.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 30 }}>
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={() => setSelected(allChecked ? [] : students.map((u) => u.id))}
                      aria-label="Select all students shown"
                    />
                  </th>
                  <th>Name</th>
                  <th>Role</th>
                  <th className="right">Cash</th>
                  <th className="right">Account value</th>
                  <th className="right">Return</th>
                  <th>Last login</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td>
                      {u.role === "STUDENT" && (
                        <input
                          type="checkbox"
                          checked={selected.includes(u.id)}
                          onChange={() => setSelected((s) => (s.includes(u.id) ? s.filter((x) => x !== u.id) : [...s, u.id]))}
                          aria-label={`Select ${u.name}`}
                        />
                      )}
                    </td>
                    <td>
                      <Link to={`/app/admin/users/${u.id}`} className="strong" style={{ color: "var(--text)" }}>
                        {u.name}
                      </Link>
                      <div className="sym-sub">{u.email}</div>
                    </td>
                    <td>
                      <RoleBadge role={u.role} />
                    </td>
                    <td className="right num">{u.role === "STUDENT" ? money(u.cash) : ""}</td>
                    <td className="right num">{u.role === "STUDENT" ? compactMoney(u.total_value) : ""}</td>
                    <td className={`right num ${tone(u.total_pnl)}`}>{u.role === "STUDENT" && u.capital ? percent((u.total_pnl / u.capital) * 100) : ""}</td>
                    <td className="muted small">{ago(u.last_login_at)}</td>
                    <td>
                      {!u.is_active ? (
                        <span className="pill down">Disabled</span>
                      ) : u.role === "TRADER" && !u.is_approved ? (
                        <span className="pill accent">Waiting</span>
                      ) : (
                        <span className="pill up">Active</span>
                      )}
                    </td>
                    <td className="right nowrap">
                      {u.role === "TRADER" && !u.is_approved && (
                        <button className="sm primary" onClick={() => act(`/admin/users/${u.id}/approve`, { is_approved: true })}>
                          Approve
                        </button>
                      )}{" "}
                      {u.role !== "ADMIN" && (
                        <button className={`sm ${u.is_active ? "danger" : ""}`} onClick={() => act(`/admin/users/${u.id}/active`, { is_active: !u.is_active })}>
                          {u.is_active ? "Disable" : "Enable"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No users match" text="Try another filter or search." />
        )}
      </Panel>
      {drawer === "fund" && <MoneyDrawer users={users} selected={selected} onClose={() => setDrawer("")} onDone={reload} />}
      {drawer === "create" && <CreateDrawer onClose={() => setDrawer("")} onDone={reload} />}
    </div>
  );
}
