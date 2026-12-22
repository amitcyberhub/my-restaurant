"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, useSession } from "../../lib/client-api";

type Activity = { id: string; actor_id: string; actor_role: string; actor_name: string; staff_code: string; action: string; order_id: string | null; details: Record<string, any>; created_at: string };
type StaffReport = { id: string; staff_code: string | null; full_name: string | null; role: string; is_active: boolean; activity_count: number; activities: Activity[] };
type Report = { date: string; owner_activities: Activity[]; staff: StaffReport[]; totals: { owner: number; staff: number; staff_members: number } };
const labels: Record<string, string> = { order_confirm_cash: "Confirmed cash payment", order_accept: "Accepted order", order_preparing: "Started preparing order", order_ready: "Marked order ready", order_delivered: "Delivered order", order_cancel: "Cancelled order", staff_created: "Created staff account", staff_updated: "Updated staff details", staff_activated: "Activated staff account", staff_deactivated: "Deactivated staff account", staff_role_assigned: "Changed staff role", password_reset: "Reset staff password", report_downloaded: "Downloaded report", shift_created: "Scheduled staff shift", payroll_created: "Created payroll record", payroll_paid: "Marked payroll as paid", payroll_reopened: "Reopened payroll record" };
const roleName: Record<string, string> = { manager: "Manager", cashier: "Cashier", kitchen: "Kitchen Staff", waiter: "Waiter", admin: "Legacy Admin" };
const when = (v: string) => new Date(v).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
function ActivityList({ items }: { items: Activity[] }) { return !items.length ? <p className="empty-note">इस तारीख पर कोई Activity रिकॉर्ड नहीं हुई।</p> : <div className="activity">{items.map(a => <div key={a.id} className="cart-row" style={{ alignItems: "flex-start" }}><div><b>{labels[a.action] || a.action.replaceAll("_", " ")}</b>{a.order_id && <small className="sub">Order #{a.order_id.slice(0, 8)}</small>}{a.details?.role && <small className="sub">Role: {a.details.role}</small>}</div><time>{when(a.created_at)}</time></div>)}</div>; }
export default function ActivityReportsPage() {
  const { me, checking } = useSession(["owner"], "/login");
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const load = useCallback(async () => { setError(""); try { setReport(await api<Report>(`/api/admin/activity-reports?date=${encodeURIComponent(date)}`)); } catch (e: any) { setError(e.message || "Report could not load."); } }, [date]);
  useEffect(() => { if (me) void load(); }, [me, load]);
  if (checking || !me) return <main className="page"><div className="panel">Checking Owner access…</div></main>;
  return <main className="page stack">
    <header className="page-head"><div><p className="eyebrow">OWNER CONTROL</p><h1>Daily Activity Reports</h1><p className="muted">Owner और हर Staff की गतिविधियाँ अलग-अलग रिकॉर्ड में।</p></div><Link className="btn-outline" href="/operations">← Owner Dashboard</Link></header>
    <section className="panel2"><div className="row-between"><div><h2>Report Date</h2><p className="muted fine">दिन की सीमा India Standard Time (IST) के अनुसार है।</p></div><input type="date" value={date} onChange={e => setDate(e.target.value)} /></div>{error && <p className="error-text">{error}</p>}<div className="stats-grid"><div className="stat"><span>Owner Actions</span><b>{report?.totals.owner ?? "—"}</b></div><div className="stat"><span>Staff Actions</span><b>{report?.totals.staff ?? "—"}</b></div><div className="stat"><span>Staff Members</span><b>{report?.totals.staff_members ?? "—"}</b></div></div></section>
    <section className="panel2"><h2>① Owner Activity – अलग रिपोर्ट</h2><p className="muted fine">Owner द्वारा किए गए Actions यहाँ ही दिखेंगे; इन्हें Staff की Activity में नहीं जोड़ा जाएगा।</p><ActivityList items={report?.owner_activities || []}/></section>
    <section className="panel2"><h2>② Staff-wise Daily Activity – अलग-अलग रिपोर्ट</h2><p className="muted fine">हर व्यक्ति का Staff ID, नाम, Role और अपना Activity Record। एक ही Role वाले Staff भी आपस में Merge नहीं होंगे।</p>
      {!report ? <p className="muted">Loading Staff Reports…</p> : report.staff.map(s => <article key={s.id} className="panel" style={{ marginTop: 12 }}><div className="row-between" style={{ gap: 12, flexWrap: "wrap" }}><div><b className="mono">{s.staff_code || "ID not assigned"}</b><h3 style={{ margin: "4px 0" }}>{s.full_name || "Unnamed Staff"}</h3><span className="muted">{roleName[s.role] || s.role} · {s.is_active ? "Active" : "Inactive"} · {s.activity_count} Actions</span></div><button className="btn-outline" onClick={() => setExpanded(expanded === s.id ? null : s.id)}>{expanded === s.id ? "Hide Report" : "View Full Daily Report"}</button></div>{expanded === s.id && <div style={{ marginTop: 14 }}><ActivityList items={s.activities}/></div>}</article>)}
    </section>
  </main>;
}
