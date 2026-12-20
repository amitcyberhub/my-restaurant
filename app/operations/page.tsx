"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../../lib/supabase";

type Order = {
  id: string; table_number: number; status: string; total: number; payment_status: string;
  payment_method: string; eta_minutes: number | null; estimated_ready_at: string | null;
  customer_name: string | null; customer_mobile: string | null; special_instructions?: string | null;
  created_at: string; order_items: { quantity: number; unit_price: number; menu_items: { name: string } | null }[];
};
type Complaint = {
  id: string; order_id: string; customer_name: string; customer_mobile: string; category: string;
  details: string; status: string; resolution_notes: string; created_at: string;
};

export default function Operations() {
  const [role, setRole] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [sound, setSound] = useState(false);
  const [eta, setEta] = useState("");
  const audio = useRef<AudioContext | null>(null);

  const beep = () => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = audio.current || new Ctx(); audio.current = ctx;
      if (ctx.state === "suspended") void ctx.resume();
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = 880; gain.gain.value = .13;
      osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + .24);
    } catch {}
  };

  const enableSound = async () => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) { setMsg("This browser does not support sound alerts."); return; }
      audio.current = new Ctx();
      await audio.current.resume();
      setSound(true);
      beep();
    } catch { setMsg("Please allow audio in your browser and try again."); }
  };

  const load = async (token?: string, currentRole = role) => {
    const { data } = await supabase.auth.getSession();
    const access = token || data.session?.access_token;
    if (!access) return;
    const r = await fetch("/api/features/orders", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
    const j = await r.json();
    if (!r.ok) { setMsg(j.error || "Orders could not load."); return; }
    setOrders(j.orders || []);
    if (currentRole === "owner" || currentRole === "manager") {
      const cr = await fetch("/api/features/complaints", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
      const cj = await cr.json();
      if (cr.ok) setComplaints(cj.complaints || []);
    }
  };

  useEffect(() => {
    let alive = true;
    let channels: any[] = [];
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) { location.href = "/login"; return; }
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.session.user.id).single();
      if (!alive) return;
      if (!profile || !["owner", "manager", "cashier", "kitchen", "waiter"].includes(profile.role)) {
        setMsg("This account is not assigned an active staff role."); return;
      }
      const currentRole = profile.role; setRole(currentRole);
      await load(data.session.access_token, currentRole);

      const orderChannel = supabase.channel(`mr-orders-${data.session.user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, (payload: any) => {
          const n = payload.new || {}, o = payload.old || {};
          if (sound) {
            if (currentRole === "manager" && payload.eventType === "INSERT") beep();
            if (currentRole === "owner" && payload.eventType === "INSERT") beep();
            if (currentRole === "kitchen" && n.payment_status === "paid" && n.status === "new" && (o.payment_status !== "paid" || o.status !== "new")) beep();
            if (currentRole === "kitchen" && payload.eventType === "UPDATE" && n.special_instructions && n.special_instructions !== o.special_instructions) beep();
            if (currentRole === "cashier" && payload.eventType === "INSERT" && n.payment_method === "cash" && n.payment_status === "pending") beep();
            if (currentRole === "cashier" && n.payment_method === "cash" && n.payment_status === "paid" && o.payment_status !== "paid") beep();
            if (currentRole === "owner" && n.payment_status === "paid" && o.payment_status !== "paid") beep();
            if ((currentRole === "waiter" || currentRole === "owner") && n.status === "ready" && o.status !== "ready") beep();
            if (currentRole === "owner" && n.status === "delivered" && o.status !== "delivered") beep();
          }
          void load(data.session!.access_token, currentRole);
        }).subscribe();
      channels.push(orderChannel);

      if (currentRole === "kitchen") {
        const itemsChannel = supabase.channel(`mr-order-items-${data.session.user.id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_items" }, async (payload: any) => {
            const orderId = payload.new?.order_id;
            if (orderId) {
              const check = await fetch(`/api/orders/${orderId}`, { cache: "no-store" });
              const linkedOrder = await check.json();
              if (sound && linkedOrder.payment_status === "paid" && !["delivered", "cancelled"].includes(linkedOrder.status)) beep();
            }
            void load(data.session!.access_token, currentRole);
          }).subscribe();
        channels.push(itemsChannel);
      }
      if (currentRole === "owner" || currentRole === "manager") {
        const complaintChannel = supabase.channel(`mr-complaints-${data.session.user.id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "restaurant_complaints" }, () => {
            if (sound) beep();
            void load(data.session!.access_token, currentRole);
          }).subscribe();
        channels.push(complaintChannel);
      }
    });
    return () => { alive = false; channels.forEach(c => supabase.removeChannel(c)); audio.current?.close().catch(() => {}); };
  }, [sound]);

  const action = async (id: string, actionName: string) => {
    setBusy(id + actionName);
    const { data } = await supabase.auth.getSession();
    const r = await fetch(`/api/features/orders/${id}/action`, {
      method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` },
      body: JSON.stringify({ action: actionName, eta_minutes: eta ? Number(eta) : undefined })
    });
    const j = await r.json(); setBusy("");
    if (!r.ok) { setMsg(j.error || "Action failed"); return; }
    setMsg("Order updated successfully."); await load(data.session?.access_token);
  };

  const updateComplaint = async (c: Complaint, status: string) => {
    setBusy(c.id);
    const { data } = await supabase.auth.getSession();
    const r = await fetch(`/api/features/complaints/${c.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}` },
      body: JSON.stringify({ status, resolution_notes: c.resolution_notes || "" })
    });
    const j = await r.json(); setBusy("");
    if (!r.ok) { setMsg(j.error || "Complaint update failed"); return; }
    setMsg("Complaint status updated."); await load(data.session?.access_token);
  };

  const allowed = ["owner", "manager", "cashier", "kitchen", "waiter"].includes(role);
  const owner = role === "owner", manager = role === "manager", supervisor = owner || manager;
  const heading = owner ? "Owner Dashboard" : manager ? "Manager Dashboard" : role === "cashier" ? "Cashier Dashboard" : role === "kitchen" ? "Kitchen Dashboard" : "Waiter Dashboard";
  const count = (s: string) => orders.filter(o => o.status === s).length;
  const pendingComplaints = complaints.filter(c => c.status === "pending").length;
  const completed = count("delivered");
  const stats = supervisor ? [
    ["Total Orders", orders.length], ["New Orders", count("new") + count("awaiting_cash") + count("pending_payment")],
    ["Preparing", count("preparing")], ["Ready", count("ready")],
    ["Completed Orders", completed], ["Pending Complaints", pendingComplaints]
  ] : role === "cashier" ? [["Cash Orders", orders.length], ["Cash Due", orders.filter(o => o.payment_status === "pending").length], ["Payment Received", orders.filter(o => o.payment_status === "paid").length]] :
    role === "kitchen" ? [["Kitchen Queue", orders.length], ["New", count("new")], ["Preparing", count("preparing")]] :
    [["Ready to Serve", count("ready")], ["Assigned Queue", orders.length]];

  if (!role) return <main className="page"><div className="panel">{msg || "Loading operations…"}</div></main>;
  if (!allowed) return <main className="page"><div className="panel">Access denied. <Link href="/">Return to customer website</Link></div></main>;

  return <main className="page">
    <div className="page-head"><div><span className="eyebrow">MY RESTAURANT · LIVE OPERATIONS</span><h1>{heading}</h1><p className="muted">Live role-based work queue · {role}</p></div>
      <div><Link className="btn" href="/">Customer Website</Link> <button className="btn" onClick={async () => { await supabase.auth.signOut(); location.href = "/login"; }}>Sign out</button></div>
    </div>
    <div className="panel" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn" onClick={enableSound}>{sound ? "✓ Sound enabled" : "Enable sound alerts"}</button>
      <span className="muted">Enable sound once in this browser. Browser audio permission is required.</span>
    </div>
    {msg && <p className="notice">{msg}</p>}

    {supervisor && <section className="management-hub">
      <div className="management-section-heading"><span className="eyebrow">WORKSPACE · {owner ? "OWNER CONTROL" : "MANAGER ACCESS"}</span><h2>{owner ? "Management Control Center" : "Manager Workspace"}</h2><p className="muted">{owner ? "Every restaurant operation, team and business setting in one place." : "Daily restaurant operations and team coordination with assigned access."}</p></div>
      <div className="management-group">
        <div className="management-group-title"><span>01</span><div><h3>Daily Operations</h3><p>Live orders, tables and business reporting</p></div></div>
        <div className="management-cards">
          <Link className="management-card management-card-featured" href="#live-orders"><span className="management-icon">↗</span><small>LIVE · QR SCAN & ORDER</small><h3>QR Order Management</h3><p>Monitor incoming table orders, accept orders and follow kitchen-to-table status.</p><b>Open live orders →</b></Link>
          <Link className="management-card" href="/manager-control"><span className="management-icon">▦</span><small>TABLES · MENU · QR</small><h3>Restaurant & Table Management</h3><p>Manage menu availability, table status, table QR codes and dining operations.</p><b>Manage restaurant →</b></Link>
          <Link className="management-card" href="/admin/photos"><span className="management-icon">▧</span><small>HOMEPAGE · PHOTO GALLERY</small><h3>Photo Manager</h3><p>Upload real restaurant photos, auto-compress to WebP, publish or hide homepage gallery images.</p><b>Manage photos →</b></Link>\n          <Link className="management-card" href="/manager-reports"><span className="management-icon">▤</span><small>INSIGHTS</small><h3>Reports & Reviews</h3><p>Review sales, order performance, staff activity and customer feedback.</p><b>View reports →</b></Link>
        </div>
      </div>
      {owner && <div className="management-group management-owner-group">
        <div className="management-group-title"><span>02</span><div><h3>Owner Settings & Control</h3><p>Restricted settings that only the restaurant owner can change</p></div></div>
        <div className="management-cards">
          <Link className="management-card" href="/manager-control"><span className="management-icon">⌘</span><small>QR CONFIGURATION</small><h3>QR Scan Order Settings</h3><p>Open table and QR controls. Dedicated order-rule settings still need their own backend configuration.</p><b>Open QR controls →</b></Link>
          <Link className="management-card" href="/manager-settings"><span className="management-icon">⚙</span><small>RECEIPT & BUSINESS</small><h3>Receipt Settings</h3><p>Update restaurant details printed on customer receipts.</p><b>Open settings →</b></Link>
          <Link className="management-card" href="/manager-growth"><span className="management-icon">✦</span><small>WEBSITE CONTENT</small><h3>Growth Studio</h3><p>Manage homepage content, offers and coupons.</p><b>Open growth studio →</b></Link>
          <Link className="management-card" href="/staff-management"><span className="management-icon">♙</span><small>TEAM & ACCESS</small><h3>Staff Management</h3><p>Assign staff roles and manage access to restaurant workspaces.</p><b>Manage staff →</b></Link>
        </div>
      </div>}
      {manager && <div className="management-note"><b>Manager access:</b> You can handle daily operations and reporting. Owner-only business settings, QR configuration and staff permission changes remain restricted.</div>}
    </section>}

    <h2 id="live-orders" className="operations-section-title">Important Information · {supervisor ? "All Orders" : "My Work"}</h2>
    <div className="admin-grid">
      {stats.map(([label, value]) => <div className="panel" key={String(label)}><p className="muted">{label}</p><h2 style={{ margin: 0 }}>{value}</h2></div>)}
    </div>

    {role === "cashier" && <h2>Cash on Counter · Payment Collection</h2>}
    {role === "kitchen" && <h2>Kitchen Queue · Food Preparation</h2>}
    {role === "waiter" && <h2>Food Ready · Serve Customer</h2>}
    <section className="order-grid">
      {orders.map(o => <article className="order-card" key={o.id}>
        <div className="page-head"><b>Order #{o.id.slice(0,8)} · Table {o.table_number}</b><span className="status">{o.payment_method === "cash" && o.payment_status === "pending" ? "CASH DUE" : o.status.toUpperCase()}</span></div>
        <p><b>{o.customer_name || "Customer"}</b> · {o.customer_mobile || "Mobile not provided"}</p>
        <p className="muted">{new Date(o.created_at).toLocaleString()} · {o.payment_method} · Payment: {o.payment_status === "paid" ? "PAID" : o.payment_status}</p>
        {o.estimated_ready_at && o.status === "preparing" && <p className={new Date(o.estimated_ready_at).getTime() < Date.now()?"notice error":"muted"}>{new Date(o.estimated_ready_at).getTime() < Date.now()?"Preparation is running late. Please check this order.":`Estimated ready: ${new Date(o.estimated_ready_at).toLocaleTimeString()}`}</p>}
        {role === "cashier" && o.payment_method === "cash" && o.payment_status === "paid" && <p className="notice">✓ Cash Payment Received</p>}
        {(o.order_items || []).map((x, i) => <div className="cart-row" key={i}><span>{x.quantity} × {x.menu_items?.name || "Dish"}</span><b>₹{(x.quantity*x.unit_price).toFixed(0)}</b></div>)}
        {o.special_instructions && <div className="notice"><b>Special Instructions:</b> {o.special_instructions}</div>}
        <div className="cart-row"><b>Total</b><b>₹{Number(o.total).toFixed(0)}</b></div>
        {o.payment_method === "cash" && o.payment_status === "pending" && (role === "cashier" || owner) && <button className="btn" disabled={!!busy} onClick={() => action(o.id,"confirm_cash")}>Confirm cash collected</button>}
        {o.payment_status === "paid" && o.status === "new" && (role === "kitchen" || supervisor) && <button className="btn" disabled={!!busy} onClick={() => action(o.id,"accept")}>Accept Order</button>}
        {o.payment_status === "paid" && o.status === "new" && (role === "kitchen" || supervisor) && (
  <div>
    <label>Preparation time (minutes)</label>
    <input
      type="number"
      min="1"
      max="240"
      value={eta}
      placeholder={String(o.eta_minutes || 20)}
      onChange={e => setEta(e.target.value)}
    />
    <button
      className="btn"
      disabled={!!busy}
      onClick={() => action(o.id, "accept")}
    >
      Accept Order & Start Preparing
    </button>
  </div>
)}
        {o.payment_status === "paid" && o.status === "preparing" && (role === "kitchen" || supervisor) && <button className="btn" disabled={!!busy} onClick={() => action(o.id,"ready")}>Food Ready</button>}
        {o.status === "ready" && (role === "waiter" || supervisor) && <button className="btn" disabled={!!busy} onClick={() => action(o.id,"delivered")}>Mark Delivered</button>}
        {supervisor && o.status !== "delivered" && o.status !== "cancelled" && <button className="btn" style={{ marginTop: 8 }} disabled={!!busy} onClick={() => action(o.id,"cancel")}>Cancel Order</button>}
      </article>)}
      {!orders.length && <div className="panel empty">No orders in this queue.</div>}
    </section>

    {supervisor && <section style={{ marginTop: 30 }}>
      <h2>Customer Complaints · Pending {pendingComplaints}</h2>
      <div className="order-grid">
        {complaints.map(c => <article className="order-card" key={c.id}>
          <div className="page-head"><b>Complaint · Order #{c.order_id.slice(0,8)}</b><span className="status">{c.status.replaceAll("_"," ").toUpperCase()}</span></div>
          <p><b>{c.customer_name}</b> · {c.customer_mobile}</p>
          <p><b>{c.category}</b></p><p>{c.details}</p>
          <label>Resolution Notes</label><textarea rows={2} value={c.resolution_notes || ""} onChange={e=>setComplaints(old=>old.map(x=>x.id===c.id?{...x,resolution_notes:e.target.value}:x))}/>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
            <button className="btn" disabled={!!busy} onClick={() => updateComplaint(c,"pending")}>Pending</button>
            <button className="btn" disabled={!!busy} onClick={() => updateComplaint(c,"in_progress")}>In Progress</button>
            <button className="btn" disabled={!!busy} onClick={() => updateComplaint(c,"solved")}>Solved</button>
          </div>
        </article>)}
        {!complaints.length && <div className="panel empty">No customer complaints yet.</div>}
      </div>
    </section>}
  </main>;
}

async function enableSound() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx(); await ctx.resume();
    const oscillator = ctx.createOscillator(), gain = ctx.createGain();
    oscillator.frequency.value = 880; gain.gain.value = .12;
    oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(); oscillator.stop(ctx.currentTime + .18);
  } catch {}
}
