import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { PERMISSIONS } from "../permissions";

const emptyForm = () => ({ name: "", email: "", password: "", role: "staff", permissions: [], status: "active" });
const readableDate = value => value ? new Date(String(value).replace(" ", "T") + (String(value).includes("Z") ? "" : "Z")).toLocaleDateString() : "Never";

function UserDialog({ initial, currentUserId, onClose, onSaved }) {
  const [form, setForm] = useState(() => initial ? { ...initial, password: "", permissions: initial.permissions || [] } : emptyForm());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const editing = !!initial;
  const change = key => event => setForm(current => ({ ...current, [key]: event.target.value }));
  const togglePermission = key => setForm(current => ({ ...current, permissions: current.permissions.includes(key) ? current.permissions.filter(value => value !== key) : [...current.permissions, key] }));

  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const payload = { name: form.name, email: form.email, role: form.role, permissions: form.role === "staff" ? form.permissions : [], status: form.status };
      if (form.password) payload.password = form.password;
      if (!editing && !form.password) throw new Error("Set an initial password for this user.");
      if (form.role === "staff" && !form.permissions.length) throw new Error("Select at least one permission for a staff member.");
      if (editing) await api(`users/${initial.id}`, "PUT", payload);
      else await api("users", "POST", payload);
      onSaved(editing ? "User updated." : "User added.");
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  };

  return <div className="admin-dialog-overlay" onClick={() => !busy && onClose()} onKeyDown={event => event.key === "Escape" && !busy && onClose()}>
    <form className="panel admin-user-dialog" role="dialog" aria-modal="true" aria-labelledby="user-dialog-title" onClick={event => event.stopPropagation()} onSubmit={submit}>
      <div className="dashboard-heading"><div><span className="section-kicker">TEAM ACCESS</span><h2 id="user-dialog-title">{editing ? "Edit user" : "Add user"}</h2></div><button className="text-button" type="button" disabled={busy} onClick={onClose}>Close</button></div>
      <div className="form2">
        <label>Full name<input required maxLength={120} autoFocus value={form.name} onChange={change("name")} placeholder="Jordan Lee" /></label>
        <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={form.email} onChange={change("email")} placeholder="jordan@example.com" /></label>
        <label>Category<select disabled={editing && initial.id === currentUserId} value={form.role} onChange={event => setForm(current => ({ ...current, role: event.target.value }))}><option value="admin">Admin</option><option value="staff">Staff</option></select></label>
        {editing && <label>Account status<select disabled={initial.id === currentUserId} value={form.status} onChange={change("status")}><option value="active">Active</option><option value="inactive">Suspended</option></select></label>}
        <label>{editing ? "New password (optional)" : "Initial password"}<input type="password" minLength={10} maxLength={200} autoComplete={editing ? "new-password" : "new-password"} required={!editing} value={form.password} onChange={change("password")} placeholder={editing ? "Leave blank to keep current password" : "At least 10 characters"} /></label>
      </div>
      {form.role === "admin" ? <p className="field-note user-role-note">Admins can access every section, including user management.</p> : <fieldset className="user-permissions"><legend>Staff permissions</legend><p className="field-note">Choose which sections this staff member can open.</p><div className="user-permission-grid">{PERMISSIONS.map(permission => <label className="user-permission" key={permission.key}><input type="checkbox" checked={form.permissions.includes(permission.key)} onChange={() => togglePermission(permission.key)} /><span><b>{permission.label}</b><small>{permission.detail}</small></span></label>)}</div></fieldset>}
      {error && <div className="msg err" role="alert">{error}</div>}
      <div className="row"><button className="btn" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Add user"}</button><button className="btn ghost" type="button" disabled={busy} onClick={onClose}>Cancel</button></div>
    </form>
  </div>;
}

export default function Users({ currentUserId }) {
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    try { setRows(await api("users")); setError(""); }
    catch (issue) { setError(issue.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => rows.filter(user => {
    const matchesSearch = [user.name, user.email].join(" ").toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch && (!roleFilter || user.role === roleFilter) && (!statusFilter || user.status === statusFilter);
  }), [rows, search, roleFilter, statusFilter]);
  const saved = async message => { setAdding(false); setEditing(null); setNotice(message); await load(); };
  const resetFilters = () => { setSearch(""); setRoleFilter(""); setStatusFilter(""); };

  const toggleStatus = async user => {
    setBusyId(user.id); setNotice(""); setError("");
    try { await api(`users/${user.id}`, "PUT", { status: user.status === "active" ? "inactive" : "active" }); setNotice(user.status === "active" ? "User suspended." : "User activated."); await load(); }
    catch (issue) { setError(issue.message); }
    finally { setBusyId(null); }
  };

  return <>
    {error && <div className="msg err" role="alert">{error}</div>}{notice && <div className="msg" role="status">{notice}</div>}
    <section className="customer-directory users-directory">
      <div className="customer-directory-heading"><div><h2>Users <span>{rows.length}</span></h2></div><button className="customer-primary" type="button" onClick={() => setAdding(true)}><svg className="customer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Add user</button></div>
      <div className="table-tools"><div className="table-filter-fields"><label className="table-search">Search users<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name or email" /></label><label>Category<select value={roleFilter} onChange={event => setRoleFilter(event.target.value)}><option value="">All categories</option><option value="admin">Admin</option><option value="staff">Staff</option></select></label><label>Status<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Suspended</option></select></label><button className="btn sm ghost filter-reset" type="button" onClick={resetFilters}>Reset filters</button></div><div className="table-result-count" role="status">Showing <b>{shown.length}</b> of {rows.length} users</div></div>
      <div className="table-wrap"><table className="tbl" aria-label="Platform users"><thead><tr><th>User</th><th>Category</th><th>Permissions</th><th>Status</th><th>Last sign in</th><th>Actions</th></tr></thead><tbody>{shown.map(user => <tr key={user.id}><td data-label="User"><b>{user.name}</b><small className="sub">{user.email}</small></td><td data-label="Category"><span className="user-role-pill">{user.role === "admin" ? "Admin" : "Staff"}</span></td><td data-label="Permissions">{user.role === "admin" ? "All sections" : (user.permissions || []).length ? (user.permissions || []).map(key => PERMISSIONS.find(item => item.key === key)?.label).filter(Boolean).join(", ") : "No sections"}</td><td data-label="Status"><span className={`user-status ${user.status}`}>{user.status === "active" ? "Active" : "Suspended"}</span></td><td data-label="Last sign in">{readableDate(user.last_login)}</td><td data-label="Actions"><div className="row user-actions"><button className="btn sm ghost" type="button" onClick={() => setEditing(user)}>Edit</button><button className={`btn sm ${user.status === "active" ? "red" : "ghost"}`} type="button" disabled={busyId === user.id || user.id === currentUserId} onClick={() => toggleStatus(user)}>{busyId === user.id ? "Saving…" : user.status === "active" ? "Suspend" : "Activate"}</button></div></td></tr>)}</tbody></table>{!shown.length && <p className="empty-state">{rows.length ? "No users match these filters." : "No users have been added yet."}</p>}</div>
    </section>
    {(adding || editing) && <UserDialog key={editing?.id || "new-user"} initial={editing} currentUserId={currentUserId} onClose={() => { setAdding(false); setEditing(null); }} onSaved={saved} />}
  </>;
}
