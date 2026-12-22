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
type MyActivity = { id: string; action: string; order_id: string | null; details: Record<string, any>; created_at: string };

export default function Operations() {
  const [role, setRole] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [sound, setSound] = useState(false);
  const [desktopAlerts, setDesktopAlerts] = useState(false);
  const [lastSynced, setLastSynced] = useState("");
  const [alertCount, setAlertCount] = useState(0);
  const [activityPeriod, setActivityPeriod] = useState<"daily" | "monthly">("daily");
  const [myActivity, setMyActivity] = useState<MyActivity[]>([]);
  const [activityLabel, setActivityLabel] = useState("");
  const [activityLoading, setActivityLoading] = useState(false);
  const [waiterAlert, setWaiterAlert] = useState("");
  const [eta, setEta] = useState("");
  const audio = useRef<AudioContext | null>(null);
  const orderSnapshot = useRef<Map<string, string> | null>(null);
  const notifiedEvents = useRef<Set<string>>(new Set());
  const requestInFlight = useRef(false);

  const beep = () => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = audio.current || new Ctx(); audio.current = ctx;
      if (ctx.state === "suspended") void ctx.resume();
      const now = ctx.currentTime;
      // Three clear pulses: more noticeable than a single short beep.
      [880, 1175, 988].forEach((frequency, index) => {
        const startAt = now + index * 0.34;
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(frequency, startAt);
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.24, startAt + 0.025);
        gain.gain.setValueAtTime(0.24, startAt + 0.19);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.25);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(startAt); osc.stop(startAt + 0.27);
      });
      if ("vibrate" in navigator) navigator.vibrate([180, 90, 180]);
    } catch {}
  };

  const notifyOrder = (title: string, body: string, key: string) => {
    if (notifiedEvents.current.has(key)) return;
    notifiedEvents.current.add(key);
    if (notifiedEvents.current.size > 500) {
      const first = notifiedEvents.current.values().next().value;
      if (first) notifiedEvents.current.delete(first);
    }
    setAlertCount((n) => n + 1);
    if (sound) beep();
    if (desktopAlerts && "Notification" in window && Notification.permission === "granted") {
      try { new Notification(title, { body, tag: key }); } catch {}
    }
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

  const enableDesktopAlerts = async () => {
    if (!("Notification" in window)) { setMsg("Desktop notifications are not supported in this browser."); return; }
    try {
      const permission = await Notification.requestPermission();
      setDesktopAlerts(permission === "granted");
      if (permission !== "granted") setMsg("Please allow notifications in browser site settings.");
      else setMsg("Desktop order notifications enabled.");
    } catch { setMsg("Could not enable desktop notifications."); }
  };


  const load = async (token?: string, currentRole = role) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    try {
      const { data } = await supabase.auth.getSession();
      const access = token || data.session?.access_token;
      if (!access) return;
      const r = await fetch("/api/features/orders", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
      const j = await r.json();
      if (!r.ok) { setMsg(j.error || "Orders could not load."); return; }
      const freshOrders = (j.orders || []) as Order[];
      const nextSnapshot = new Map<string, string>();
      for (const order of freshOrders) {
        const state = `${order.payment_status}|${order.status}|${order.payment_method}`;
        nextSnapshot.set(order.id, state);
        const previous = orderSnapshot.current?.get(order.id);
        if (orderSnapshot.current && previous !== state) {
          const isNewOrder = previous === undefined;
          const key = `${order.id}:${state}`;
          const relevant =
            ((currentRole === "owner" || currentRole === "manager") && (isNewOrder || order.status === "new" || order.payment_status === "paid" || order.status === "ready")) ||
            (currentRole === "kitchen" && order.payment_status === "paid" && order.status === "new") ||
            (currentRole === "cashier" && order.payment_method === "cash" && (isNewOrder || order.payment_status === "pending" || order.payment_status === "paid")) ||
            (currentRole === "waiter" && order.status === "ready");
          if (relevant) notifyOrder(
            `Order update · #${order.id.slice(0, 8)}`,
            `Table ${order.table_number} · ${order.status.replaceAll("_", " ")} · ${order.payment_status}`,
            key
          );
        }
      }
      // The first successful fetch is a silent baseline; recovery polling only alerts on changes after that.
      orderSnapshot.current = nextSnapshot;
      setOrders(freshOrders);
      setLastSynced(new Date().toLocaleTimeString());
      if (currentRole === "owner" || currentRole === "manager") {
        const cr = await fetch("/api/features/complaints", { headers: { Authorization: `Bearer ${access}` }, cache: "no-store" });
        const cj = await cr.json();
        if (cr.ok) setComplaints(cj.complaints || []);
      }
    } catch {
      setMsg("Connection interrupted. Automatic order sync will retry shortly.");
    } finally {
      requestInFlight.current = false;
    }
  };

  const loadMyActivity = async () => {
    if (!role || role === "owner") return;
    setActivityLoading(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const r = await fetch(`/api/staff/my-activity?period=${activityPeriod}`, {
        headers: { Authorization: `Bearer ${data.session.access_token}` }, cache: "no-store"
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Work report unavailable.");
      setMyActivity(j.activities || []);
      setActivityLabel(j.label || "");
    } catch (e: any) {
      setMsg(e.message || "Could not load your work report.");
    } finally { setActivityLoading(false); }
  };

  useEffect(() => {
    if (role && role !== "owner") void loadMyActivity();
  }, [role, activityPeriod]);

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
          // Realtime is the fast path; load() diffs the latest server snapshot and deduplicates alerts.
          void load(data.session!.access_token, currentRole);
        }).subscribe();
      channels.push(orderChannel);

      if (["waiter", "owner", "manager"].includes(currentRole)) {
        const waiterChannel = supabase.channel(`mr-waiter-calls-${data.session.user.id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "restaurant_waiter_calls" }, (payload: any) => {
            const call = payload.new || {};
            const message = `New ${call.request_type === "waiter" ? "Call Waiter" : "table service"} request · Table ${call.table_number}`;
            setWaiterAlert(message);
            notifyOrder("New table service request", message, `waiter-call:${call.id || call.created_at || call.table_number}`);
          }).subscribe();
        channels.push(waiterChannel);
      }

      if (currentRole === "kitchen") {
        const itemsChannel = supabase.channel(`mr-order-items-${data.session.user.id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "order_items" }, async (payload: any) => {
            const orderId = payload.new?.order_id;
            // Item inserts can arrive before the parent order update; refresh from the server.
            // The order snapshot diff produces one deduplicated alert for the ticket.
            if (orderId) void load(data.session!.access_token, currentRole);
          }).subscribe();
        channels.push(itemsChannel);
      }
      if (currentRole === "owner" || currentRole === "manager") {
        const complaintChannel = supabase.channel(`mr-complaints-${data.session.user.id}`)
          .on("postgres_changes", { event: "INSERT", schema: "public", table: "restaurant_complaints" }, (payload: any) => {
            const c = payload.new || {};
            notifyOrder("New customer complaint", `Order #${String(c.order_id || "").slice(0, 8)} · ${c.category || "Customer feedback"}`, `complaint:${c.id}`);
            void load(data.session!.access_token, currentRole);
          }).subscribe();
        channels.push(complaintChannel);
      }
    });

    // Recovery path: poll every 5 seconds, and refresh immediately after tab focus/network recovery.
    const recoveryTimer = window.setInterval(() => {
      if (role && document.visibilityState === "visible" && navigator.onLine) void load(undefined, role);
    }, 5000);
    const onVisible = () => { if (role && document.visibilityState === "visible") void load(undefined, role); };
    const onOnline = () => { if (role) void load(undefined, role); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      window.clearInterval(recoveryTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      channels.forEach(c => supabase.removeChannel(c));
    };
  }, [sound, desktopAlerts, role]);

  useEffect(() => () => { audio.current?.close().catch(() => {}); }, []);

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
      <button className="btn" onClick={enableSound}>{sound ? "✓ Sound enabled" : "Enable loud sound alerts"}</button>
      <button className="btn" onClick={enableDesktopAlerts}>{desktopAlerts ? "✓ Desktop alerts enabled" : "Enable desktop notifications"}</button>
      <span className="muted">Realtime alerts + 5-second recovery sync · Last sync: {lastSynced || "Connecting…"} · New alerts: {alertCount}</span>
    </div>
    {msg && <p className="notice">{msg}</p>}
    {waiterAlert && <div className="notice" role="status" style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><b>🔔 {waiterAlert}</b><Link className="btn" href="/service-requests">Open request</Link><button className="btn" onClick={()=>setWaiterAlert("")}>Dismiss</button></div>}

    {supervisor && <div className="admin-grid">
      <Link className="panel" href="/manager-control"><h2>Restaurant Management</h2><p className="muted">Menu, tables, QR codes and availability</p></Link>
      {owner && <Link className="panel" href="/manager-settings"><h2>Receipt Settings</h2><p className="muted">Receipt restaurant name, address and contact details</p></Link>}
      <Link className="panel" href="/manager-reports"><h2>Reports & Reviews</h2><p className="muted">Sales, staff activity and customer ratings</p></Link>
      {owner && <Link className="panel" href="/manager-growth"><h2>Growth Studio</h2><p className="muted">Owner-only homepage settings, offers and coupons</p></Link>}
      {owner && <Link className="panel" href="/staff-management"><h2>Staff & Permissions</h2><p className="muted">Create staff roles and control access</p></Link>}
    </div>}

    <h2>Important Information · {supervisor ? "All Orders" : "My Work"}</h2>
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

    {role !== "owner" && <section className="panel" style={{ marginTop: 28 }}>
      <div className="page-head" style={{ alignItems: "center" }}>
        <div><h2>My Work Reports</h2><p className="muted">आपकी अपनी Daily और Monthly Activity · {activityLabel || "Loading…"}</p></div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" aria-pressed={activityPeriod === "daily"} onClick={() => setActivityPeriod("daily")}>Daily</button>
          <button className="btn" aria-pressed={activityPeriod === "monthly"} onClick={() => setActivityPeriod("monthly")}>Monthly</button>
        </div>
      </div>
      <div className="admin-grid">
        <div className="panel"><p className="muted">Total Actions</p><h2>{activityLoading ? "…" : myActivity.length}</h2></div>
        <div className="panel"><p className="muted">Order-related Actions</p><h2>{activityLoading ? "…" : myActivity.filter(a => !!a.order_id).length}</h2></div>
      </div>
      {activityLoading ? <p className="muted">Loading your work history…</p> : myActivity.length ? <div className="activity" style={{ marginTop: 12 }}>
        {myActivity.map(a => <div className="cart-row" key={a.id} style={{ alignItems: "flex-start" }}>
          <div><b>{a.action.replaceAll("_", " ")}</b>{a.order_id && <small className="sub">Order #{a.order_id.slice(0, 8)}</small>}
            {a.details?.previous_status && <small className="sub">{a.details.previous_status} → {a.details.new_status || a.details.previous_status}</small>}
          </div><time>{new Date(a.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</time>
        </div>)}
      </div> : <p className="muted">इस अवधि में आपकी कोई Activity रिकॉर्ड नहीं हुई।</p>}
    </section>}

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
