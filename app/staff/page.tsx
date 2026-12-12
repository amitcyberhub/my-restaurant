"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { api, useSession } from "../../lib/client-api";
import { ALL_ROLES, canPerform, ROLE_LABELS, type OrderAction, type Role } from "../../lib/permissions";
import { Banner } from "../../components/ui";

type Line = { quantity: number; unit_price: number; menu_items: { name: string } | { name: string }[] | null };
type Order = { id: string; table_number: number; status: string; total: number; payment_status: string; payment_method: string; eta_minutes: number | null; created_at: string; order_items: Line[] };

const BUTTONS: { action: OrderAction; label: string; danger?: boolean }[] = [
  { action: "confirm_cash_paid", label: "Confirm cash received" },
  { action: "preparing", label: "Start preparing" },
  { action: "ready", label: "Mark ready" },
  { action: "delivered", label: "Mark delivered" },
  { action: "cancelled", label: "Cancel order", danger: true },
];

const itemName = (l: Line) => (Array.isArray(l.menu_items) ? l.menu_items[0]?.name : l.menu_items?.name) ?? "Menu item";

export default function Staff() {
  const { me, checking } = useSession(ALL_ROLES, "/login");
  const [orders, setOrders] = useState<Order[]>([]);
  const [msg, setMsg] = useState("");
  const [busyId, setBusyId] = useState("");
  const role = (me?.role || "waiter") as Role;

  const load = useCallback(async () => {
    try {
      const j = await api<{ orders: Order[] }>("/api/staff/orders");
      setOrders(j.orders);
    } catch (e: any) { setMsg(e.message); }
  }, []);

  // Live board: refresh every 5 seconds while the tab is visible.
  useEffect(() => {
    if (!me) return;
    load();
    const t = setInterval(() => { if (!document.hidden) load(); }, 5000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [me, load]);

  async function update(id: string, action: OrderAction) {
    if (action === "cancelled" && !confirm("Cancel this order? This cannot be undone.")) return;
    setBusyId(id); setMsg("");
    try { await api(`/api/orders/${id}/status`, { method: "PATCH", json: { status: action } }); }
    catch (e: any) { setMsg(e.message); }
    setBusyId(""); load();
  }

  async function logout() { await supabase.auth.signOut(); location.href = "/login"; }

  if (checking) return <main className="page">Loading staff workspace…</main>;

  const visible = orders.filter((o) => !(o.status === "cancelled" && o.payment_status !== "paid"));
  return (
    <main className="page">
      <div className="page-head">
        <div>
          <span className="eyebrow">RESTAURANT OPERATIONS</span>
          <h1>Order dashboard</h1>
          <p className="muted">Live kitchen and service queue · Signed in as {me?.full_name || "staff"} ({ROLE_LABELS[role]})</p>
        </div>
        <div><button className="btn" onClick={load}>Refresh</button> <button className="btn" onClick={logout}>Sign out</button></div>
      </div>
      {msg && <Banner kind="error" onClose={() => setMsg("")}>{msg}</Banner>}
      <div className="tabs">
        <span className="status">{visible.filter((o) => o.status === "new").length} NEW</span>
        <span className="status">{visible.filter((o) => o.status === "preparing").length} PREPARING</span>
        <span className="status">{visible.filter((o) => o.status === "ready").length} READY</span>
      </div>
      <section className="order-grid">
        {visible.map((o) => (
          <article className="order-card" key={o.id}>
            <div className="page-head">
              <b>Table {o.table_number}</b>
              <span className="status">{o.payment_method === "cash" && o.payment_status === "pending" ? "cash due" : o.status}</span>
            </div>
            <p className="muted">{new Date(o.created_at).toLocaleString()} · {o.payment_method || "online"}</p>
            {(o.order_items || []).map((x, i) => (
              <div className="cart-row" key={i}><span>{x.quantity} × {itemName(x)}</span><b>₹{x.quantity * x.unit_price}</b></div>
            ))}
            <div className="cart-row"><b>Total</b><b>₹{Number(o.total).toFixed(0)}</b></div>
            <div className="tabs">
              {BUTTONS.filter((b) => canPerform(role, b.action, o).ok).map((b) => (
                <button key={b.action} className={`btn ${b.danger ? "btn-ghost-danger" : ""}`} disabled={busyId === o.id} onClick={() => update(o.id, b.action)}>{b.label}</button>
              ))}
            </div>
          </article>
        ))}
        {!visible.length && <div className="panel empty">No orders yet. New customer orders will appear here.</div>}
      </section>
      {role === "owner" && <p className="muted" style={{ marginTop: 30 }}><Link href="/admin">Open owner dashboard →</Link></p>}
    </main>
  );
}
