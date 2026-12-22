"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

export default function Track({ params }: { params: Promise<{ id: string }> }) {
  const [id, setId] = useState("");
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [ratings, setRatings] = useState({ food_quality: 5, food_taste: 5, service_rating: 5, value_rating: 5 });
  const [review, setReview] = useState("");
  const [category, setCategory] = useState("Food Quality Issue");
  const [complaint, setComplaint] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [wifi, setWifi] = useState<any>(null);

  useEffect(() => {
    params.then(p => setId(p.id));
    try {
      const saved = JSON.parse(localStorage.getItem("mr_customer") || "{}");
      setName(saved.name || ""); setMobile(saved.mobile || "");
    } catch {}
  }, [params]);

  useEffect(() => {
    if (!id) return;
    let live = true;
    const load = async () => {
      const r = await fetch(`/api/orders/${id}`, { cache: "no-store" });
      const j = await r.json();
      if (!r.ok) { if (live) setError(j.error || "Order not found"); return; }
      if (live) { setOrder(j); if (j.payment_status === "paid") { const wr = await fetch(`/api/features/receipt/${id}`, { cache: "no-store" }); const wj = await wr.json(); if (live && wr.ok) setWifi(wj.wifi || null); } }
    };
    load();
    const timer = setInterval(load, 5000);
    return () => { live = false; clearInterval(timer); };
  }, [id]);

  const submitReview = async () => {
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/features/reviews", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: id, customer_name: name, customer_mobile: mobile, ...ratings, comment: review }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || "Review could not be submitted.");
      setMessage("Thank you! Your review has been submitted.");
      const fresh = await fetch(`/api/orders/${id}`, { cache: "no-store" }); setOrder(await fresh.json());
    } catch (e: any) { setMessage(e.message); } finally { setBusy(false); }
  };

  const submitComplaint = async () => {
    setBusy(true); setMessage("");
    try {
      const r = await fetch("/api/features/complaints", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: id, customer_name: name, customer_mobile: mobile, category, details: complaint }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || "Complaint could not be submitted.");
      setMessage("Your complaint has been sent to the restaurant Manager and Owner.");
      const fresh = await fetch(`/api/orders/${id}`, { cache: "no-store" }); setOrder(await fresh.json());
    } catch (e: any) { setMessage(e.message); } finally { setBusy(false); }
  };

  const setRating = (key: keyof typeof ratings, value: number) => setRatings(old => ({ ...old, [key]: value }));
  const ratingControl = (label: string, key: keyof typeof ratings) => (
    <div style={{ marginBottom: 10 }}><label>{label}</label><div style={{ display: "flex", gap: 8 }}>
      {[1,2,3,4,5].map(n => <button type="button" key={n} className="btn" style={{ padding: "6px 10px", opacity: ratings[key] >= n ? 1 : .45 }} onClick={() => setRating(key,n)}>{n} ★</button>)}
    </div></div>
  );

  return <main className="page">
    <Link className="brand" href="/"><span className="brand-mark">M</span><span>my<span className="brand-accent">restaurant</span><small>GOOD FOOD. GOOD MOOD.</small></span></Link>
    <div className="login-wrap panel" style={{ maxWidth: 680 }}>
      <span className="eyebrow">YOUR ORDER, YOUR MOMENT</span><h1>Order tracking</h1>
      {error && <p className="muted error">{error}</p>}
      {!order && !error && <p className="muted">Loading your order…</p>}
      {order && <>
        <div style={{ fontSize: 42, margin: 12 }}>✳</div>
        <span className="status">{order.payment_status === "paid" ? "PAID · " : ""}{String(order.status).replaceAll("_", " ").toUpperCase()}</span>
        <h2 style={{ fontFamily: "'Playfair Display'" }}>{order.payment_status === "paid" ? "Thanks for your order!" : order.payment_method === "cash" ? "Please pay cash at the counter" : "Awaiting payment confirmation"}</h2>
        <p className="muted">Order #{id.slice(0,8)} · Table {order.table_number}</p>
        {(order.items || []).map((x: any, i: number) => <div className="cart-row" key={i}><span>{x.quantity} × {x.name}</span><b>₹{x.quantity*x.unit_price}</b></div>)}
        <div className="cart-row"><b>Total</b><b>₹{Number(order.total).toFixed(0)}</b></div>
        {order.special_instructions && <div className="notice"><b>Your special instructions:</b> {order.special_instructions}</div>}
        <p className="muted">Payment: {order.payment_status || "pending"} · Method: {order.payment_method || "online"}. This page refreshes automatically.</p>
        {order.estimated_ready_at && <p className="notice">Estimated ready by: {new Date(order.estimated_ready_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p>}
        {order.payment_status === "paid" && <><button className="btn" onClick={() => window.print()} style={{ marginTop: 12 }}>Download / print receipt</button>{wifi && <section className="notice" style={{marginTop:16}}><h3>Free Guest Wi-Fi</h3><p>Network: <b>{wifi.ssid}</b></p><p>Password: <b>{wifi.password}</b></p><button className="btn" onClick={()=>navigator.clipboard?.writeText(wifi.password).then(()=>setMessage("Wi-Fi password copied." )).catch(()=>setMessage("Copy failed. Select and copy the password."))}>Copy Wi-Fi Password</button></section>}</>}
        {order.status === "delivered" && <>
          <hr style={{ margin: "24px 0", opacity: .2 }}/>
          <h2>How was your experience?</h2>
          <label>Customer name</label><input value={name} onChange={e=>setName(e.target.value)} placeholder="Your full name"/>
          <label>Mobile number</label><input inputMode="numeric" maxLength={10} value={mobile} onChange={e=>setMobile(e.target.value.replace(/\D/g,"").slice(0,10))} placeholder="10-digit mobile number"/>
          {order.review_submitted ? <p className="notice">Review already submitted for this order. Thank you!</p> : <>
            {ratingControl("Food Quality", "food_quality")}{ratingControl("Food Taste", "food_taste")}{ratingControl("Service", "service_rating")}{ratingControl("Value for Money", "value_rating")}
            <label>Review & Comments</label><textarea rows={3} value={review} onChange={e=>setReview(e.target.value)} placeholder="Share your experience..."/>
            <button className="btn" disabled={busy} onClick={submitReview}>Submit Review</button>
          </>}
          <hr style={{ margin: "24px 0", opacity: .2 }}/>
          <h2>Report a Problem / Complaint</h2>
          {order.complaint ? <div className="notice"><b>Complaint Status: {String(order.complaint.status).replaceAll("_"," ").toUpperCase()}</b>{order.complaint.resolution_notes && <p>{order.complaint.resolution_notes}</p>}</div> : <>
            <label>Complaint Category</label>
            <select value={category} onChange={e=>setCategory(e.target.value)}>
              { ["Food Quality Issue","Wrong Food Delivered","Missing Item","Food Not Fresh","Late Service","Staff Behaviour","Other Complaint"].map(x=><option key={x}>{x}</option>) }
            </select>
            <label>Complaint Details</label><textarea rows={3} value={complaint} onChange={e=>setComplaint(e.target.value)} placeholder="Describe what went wrong..."/>
            <button className="btn" disabled={busy} onClick={submitComplaint}>Submit Complaint</button>
          </>}
        </>}
      </>}
      {message && <p className="notice">{message}</p>}
      <Link className="btn" href="/" style={{ display: "inline-block", marginTop: 18 }}>Back to home</Link>
    </div>
  </main>;
}
