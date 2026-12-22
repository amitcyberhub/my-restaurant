"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "../../lib/client-api";
import { ROLE_LABELS, STAFF_ROLES, type Role } from "../../lib/permissions";
import { supabase } from "../../lib/supabase";
import { Banner, generatePassword, Modal, PasswordInput, Pill, Skeleton } from "../ui";

type Staff = { id: string; staff_code: string | null; full_name: string | null; email: string | null; phone: string | null; role: Role; is_active: boolean; created_at: string; last_sign_in_at?: string | null };
type Activity = { id: string; action: string; order_id: string | null; details: Record<string, any>; when: string; done_to_this_user: boolean };

const ACTION_TEXT: Record<string, string> = {
  login: "Signed in", order_confirm_cash_paid: "Confirmed a cash payment", order_preparing: "Started preparing an order", order_ready: "Marked an order ready",
  order_delivered: "Marked an order delivered", order_cancelled: "Cancelled an order", order_mark_refunded: "Marked an order refunded",
  staff_created: "Account created by the owner", staff_updated: "Details changed by the owner", staff_activated: "Account activated by the owner", staff_deactivated: "Account deactivated by the owner",
  staff_role_assigned: "Role assigned by the owner", password_reset: "Password reset by the owner", report_downloaded: "Downloaded a report", table_qr_generated: "Generated a table QR",
};

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "Never");

export default function StaffPanel() {
  const [list, setList] = useState<Staff[] | null>(null);
  const [err, setErr] = useState(""), [ok, setOk] = useState("");
  const [adding, setAdding] = useState(false);
  const [detail, setDetail] = useState<{ staff: Staff; activity: Activity[] } | null>(null);
  const [resetFor, setResetFor] = useState<Staff | null>(null);
  const [created, setCreated] = useState<{ email: string; password: string; name: string } | null>(null);

  const load = useCallback(async () => {
    try { setList((await api<{ staff: Staff[] }>("/api/admin/staff")).staff); }
    catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function patch(s: Staff, body: Record<string, unknown>, success: string) {
    setErr(""); setOk("");
    try { await api(`/api/admin/staff/${s.id}`, { method: "PATCH", json: body }); setOk(success); await load(); }
    catch (e: any) { setErr(e.message); }
  }
  async function toggle(s: Staff) {
    if (s.is_active && !confirm(`Deactivate ${s.full_name || s.email}? They will be signed out of everything and cannot log in until you activate them again.`)) return;
    await patch(s, { is_active: !s.is_active }, s.is_active ? "Account deactivated." : "Account activated.");
  }
  async function openDetail(s: Staff) {
    try { setDetail(await api(`/api/admin/staff/${s.id}`)); } catch (e: any) { setErr(e.message); }
  }

  const staff = (list ?? []).filter((s) => s.role !== "owner"), owners = (list ?? []).filter((s) => s.role === "owner");
  const activeCount = staff.filter((s) => s.is_active).length;

  return (
    <div className="stack">
      {err && <Banner kind="error" onClose={() => setErr("")}>{err}</Banner>}
      {ok && <Banner kind="ok" onClose={() => setOk("")}>{ok}</Banner>}
      <section className="panel2 flush">
        <div className="panel2-head pad">
          <div><h2>Team</h2><span className="muted">{list ? `${staff.length} staff · ${activeCount} active` : ""}</span></div>
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn-outline" href="/activity-reports">Daily Activity Reports</Link><button className="btn" onClick={() => setAdding(true)}>Add staff member</button></div>
        </div>
        {!list ? <div style={{ padding: 18 }}><Skeleton h={220} /></div> : (
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>Staff ID</th><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Last sign-in</th><th /></tr></thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.id} className={s.is_active ? "" : "dim"}>
                    <td className="mono">{s.staff_code || "—"}</td>
                    <td><b>{s.full_name || "—"}</b><small className="sub">{s.phone || ""}</small></td>
                    <td>{s.email}</td>
                    <td>
                      <select className="mini-select" value={s.role} aria-label={`Role for ${s.full_name || s.email}`} onChange={(e) => patch(s, { role: e.target.value }, "Role updated.")}>
                        {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                      </select>
                    </td>
                    <td><button className={`switch ${s.is_active ? "on" : ""}`} role="switch" aria-checked={s.is_active} onClick={() => toggle(s)} aria-label={`${s.is_active ? "Deactivate" : "Activate"} ${s.full_name || s.email}`}><i /></button> <small>{s.is_active ? "Active" : "Inactive"}</small></td>
                    <td>{fmt(s.last_sign_in_at)}</td>
                    <td className="row-actions"><button className="btn-quiet" onClick={() => openDetail(s)}>Details</button><button className="btn-quiet" onClick={async()=>{const next=prompt("Update staff email address",s.email||"");if(!next||next.trim().toLowerCase()===String(s.email||"").toLowerCase())return;await patch(s,{email:next},"Staff email updated.")}}>Edit email</button><button className="btn-quiet" onClick={() => setResetFor(s)}>Reset password</button></td>
                  </tr>
                ))}
                {!staff.length && <tr><td colSpan={7}><p className="empty-note">No staff yet. Add your first team member to give them their own login.</p></td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {owners.length > 0 && <p className="muted fine pad">Owner account{owners.length > 1 ? "s" : ""}: {owners.map((o) => o.email).join(", ")}. Owner access is changed in Supabase, not here.</p>}
      </section>

      <section className="panel2">
        <h2 className="h-small">What each role can do</h2>
        <ul className="role-help">
          <li><Pill tone="paid">Manager</Pill> Live order board, confirm cash, run the kitchen steps, cancel and refund orders. No sales reports.</li>
          <li><Pill tone="paid">Cashier</Pill> Confirm cash payments and cancel unpaid orders.</li>
          <li><Pill tone="paid">Kitchen staff</Pill> Start preparing and mark orders ready.</li>
          <li><Pill tone="paid">Waiter</Pill> Mark ready orders as delivered.</li>
        </ul>
      </section>

      {adding && <AddStaff onClose={() => setAdding(false)} onDone={(c) => { setAdding(false); setCreated(c); load(); }} />}
      {created && (
        <Modal title="Staff account created" onClose={() => setCreated(null)}>
          <p>Give <b>{created.name}</b> these sign-in details. The password is shown only now and is not stored anywhere in readable form.</p>
          <div className="cred"><span>Sign in at</span><b>{typeof location !== "undefined" ? location.origin : ""}/login</b><span>Email</span><b>{created.email}</b><span>Password</span><b className="mono">{created.password}</b></div>
          <div className="modal-actions">
            <button className="btn-outline" onClick={() => navigator.clipboard?.writeText(`Sign in: ${location.origin}/login\nEmail: ${created.email}\nPassword: ${created.password}`)}>Copy details</button>
            <button className="btn" onClick={() => setCreated(null)}>Done</button>
          </div>
        </Modal>
      )}
      {resetFor && <ResetPassword s={resetFor} onClose={() => setResetFor(null)} onDone={(m) => { setResetFor(null); setOk(m); }} />}
      {detail && (
        <Modal title={detail.staff.full_name || "Staff member"} onClose={() => setDetail(null)} wide>
          <div className="detail-grid">
            <div><span>Staff ID</span><b className="mono">{detail.staff.staff_code}</b></div>
            <div><span>User ID</span><b className="mono small">{detail.staff.id}</b></div>
            <div><span>Email</span><b>{detail.staff.email}</b></div>
            <div><span>Phone</span><b>{detail.staff.phone || "—"}</b></div>
            <div><span>Role</span><b>{ROLE_LABELS[detail.staff.role]}</b></div>
            <div><span>Status</span><b>{detail.staff.is_active ? "Active" : "Inactive"}</b></div>
            <div><span>Account created</span><b>{fmt(detail.staff.created_at)}</b></div>
            <div><span>Last sign-in</span><b>{fmt(detail.staff.last_sign_in_at)}</b></div>
          </div>
          <h4>Recent activity</h4>
          {!detail.activity.length ? <p className="empty-note">No activity recorded yet.</p> : (
            <ul className="activity">
              {detail.activity.map((a) => (
                <li key={a.id}><span>{ACTION_TEXT[a.action] || a.action}{a.order_id ? ` · order #${a.order_id.slice(0, 8)}` : ""}</span><time>{a.when}</time></li>
              ))}
            </ul>
          )}
        </Modal>
      )}
    </div>
  );
}

function AddStaff({ onClose, onDone }: { onClose: () => void; onDone: (c: { email: string; password: string; name: string }) => void }) {
  const [f, setF] = useState({ full_name: "", email: "", phone: "", role: "waiter", password: "" });
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api("/api/admin/staff", { json: f }); onDone({ email: f.email.trim().toLowerCase(), password: f.password, name: f.full_name.trim() }); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <Modal title="Add staff member" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        {err && <Banner kind="error">{err}</Banner>}
        <label htmlFor="s-name">Full name</label><input id="s-name" value={f.full_name} onChange={(e) => set("full_name", e.target.value)} required minLength={2} maxLength={80} />
        <label htmlFor="s-email">Email address (their login)</label><input id="s-email" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} required autoComplete="off" />
        <label htmlFor="s-phone">Mobile number (optional)</label><input id="s-phone" inputMode="numeric" value={f.phone} onChange={(e) => set("phone", e.target.value.replace(/[^\d+]/g, ""))} placeholder="10-digit number" />
        <label htmlFor="s-role">Role</label>
        <select id="s-role" value={f.role} onChange={(e) => set("role", e.target.value)}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
        <label htmlFor="s-pw">Password</label>
        <PasswordInput id="s-pw" value={f.password} onChange={(v) => set("password", v)} autoComplete="new-password" minLength={8} />
        <div className="row-gap"><button type="button" className="btn-quiet" onClick={() => set("password", generatePassword())}>Generate a strong password</button><small className="muted">At least 8 characters with a letter and a number.</small></div>
        <div className="modal-actions"><button type="button" className="btn-quiet" onClick={onClose}>Cancel</button><button className="btn" disabled={busy}>{busy ? "Creating…" : "Create account"}</button></div>
      </form>
    </Modal>
  );
}

function ResetPassword({ s, onClose, onDone }: { s: Staff; onClose: () => void; onDone: (m: string) => void }) {
  const [pw, setPw] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [shown, setShown] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api(`/api/admin/staff/${s.id}/reset-password`, { json: { password: pw } }); setShown(pw); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function email() {
    if (!s.email) return;
    setBusy(true); setErr("");
    const { error } = await supabase.auth.resetPasswordForEmail(s.email, { redirectTo: `${location.origin}/reset-password?portal=staff` });
    setBusy(false);
    if (error) setErr(error.message); else onDone(`Password reset link sent to ${s.email}.`);
  }
  return (
    <Modal title={`Reset password for ${s.full_name || s.email}`} onClose={onClose}>
      {shown ? (
        <>
          <Banner kind="ok">Password updated. {s.full_name || "They"} can sign in with it right away.</Banner>
          <div className="cred"><span>Email</span><b>{s.email}</b><span>New password</span><b className="mono">{shown}</b></div>
          <div className="modal-actions"><button className="btn-outline" onClick={() => navigator.clipboard?.writeText(`Email: ${s.email}\nPassword: ${shown}`)}>Copy details</button><button className="btn" onClick={() => onDone("Password updated.")}>Done</button></div>
        </>
      ) : (
        <form onSubmit={save} className="form-grid">
          {err && <Banner kind="error">{err}</Banner>}
          <label htmlFor="rp">New password</label>
          <PasswordInput id="rp" value={pw} onChange={setPw} autoComplete="new-password" minLength={8} />
          <div className="row-gap"><button type="button" className="btn-quiet" onClick={() => setPw(generatePassword())}>Generate a strong password</button></div>
          <div className="modal-actions">
            <button type="button" className="btn-quiet" onClick={email} disabled={busy}>Email a reset link instead</button>
            <button className="btn" disabled={busy || !pw}>{busy ? "Saving…" : "Set new password"}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
