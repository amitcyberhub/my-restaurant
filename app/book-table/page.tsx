"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type BookingOption = { id: string; option_type: "occasion" | "seating"; label: string; sort_order: number };
const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export default function BookTable() {
  const [form, setForm] = useState({ customer_name: "", customer_mobile: "", customer_email: "", reservation_date: "", reservation_time: "", party_size: "2", occasion: "Normal Dining", seating_preference: "No preference", notes: "" });
  const [options, setOptions] = useState<BookingOption[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState("");
  const occasions = options.filter(x => x.option_type === "occasion");
  const seating = options.filter(x => x.option_type === "seating");
  useEffect(() => { fetch("/api/features/reservations").then(r => r.json()).then(j => { const list: BookingOption[] = j.options || []; setOptions(list); setForm(old => ({ ...old, occasion: list.find(x => x.option_type === "occasion")?.label || "", seating_preference: list.find(x => x.option_type === "seating")?.label || "" })); }).catch(() => setMessage("Booking choices could not be loaded. Please refresh the page.")).finally(() => setOptionsLoading(false)); }, []);
  const update = (key: string, value: string) => setForm(old => ({ ...old, [key]: value }));
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage(""); setReference("");
    try {
      const response = await fetch("/api/features/reservations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, party_size: Number(form.party_size) }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Booking request could not be submitted.");
      setReference(result.reservation?.id || "");
      setMessage("Your table booking request has been received. Our team will contact you to confirm availability.");
      setForm({ customer_name: "", customer_mobile: "", customer_email: "", reservation_date: "", reservation_time: "", party_size: "2", occasion: occasions[0]?.label || "", seating_preference: seating[0]?.label || "", notes: "" });
    } catch (error: any) { setMessage(error.message || "Something went wrong. Please try again."); }
    finally { setBusy(false); }
  }
  return <main className="booking-page">
    <nav className="booking-nav"><Link href="/" className="booking-brand">✦ <span>MY RESTAURANT<small>GOOD FOOD. GOOD MOOD.</small></span></Link><div><Link href="/menu">Explore Menu</Link><Link href="/">Home</Link></div></nav>
    <section className="booking-hero"><div className="booking-hero-copy"><span className="booking-kicker">A PLACE FOR YOUR PEOPLE</span><h1>Make room for<br/><em>good moments.</em></h1><p>Birthday, anniversary, family dinner or a simple meal together — tell us your plan. We’ll help you reserve a table.</p><div className="booking-hero-points"><span>✦ No QR scan needed</span><span>✦ Free menu browsing</span><span>✦ Team confirmation</span></div></div><div className="booking-hero-art"><div className="booking-food-photo booking-food-main"/><div className="booking-food-photo booking-food-small"/><div className="booking-float-card"><b>Gather. Eat. Celebrate.</b><small>Your table is waiting.</small></div><span className="booking-orbit">GOOD<br/>FOOD<br/>CLUB</span></div></section>
    <section className="booking-content"><aside className="booking-info"><span className="booking-kicker">YOUR RESERVATION</span><h2>Every occasion<br/>deserves a <em>table.</em></h2><p>Share your preferred date, time and guest count. Your request will be sent to the restaurant team for confirmation.</p><div className="booking-occasion-list">{occasions.slice(1, 6).map(item => (
  <div key={item.id}>
    <span>✧</span>
    {item.label}
  </div>
))}
</div><div className="booking-note"><b>How it works</b><ol><li>Submit your booking details.</li><li>Our team checks table availability.</li><li>We contact you to confirm your reservation.</li><li>Your table is reserved after confirmation.</li></ol></div><p className="booking-small-print">Submitting a request does not automatically confirm a reservation. Table availability and any applicable advance payment will be communicated by the restaurant.</p></aside>
    <form className="booking-form" onSubmit={submit}><div className="booking-form-heading"><span>BOOK YOUR TABLE</span><h2>Let’s plan your visit.</h2><p>Fields marked * are required.</p>{optionsLoading && <p className="muted">Loading booking choices…</p>}</div>
      <div className="booking-fields"><label>Full name *<input required maxLength={100} autoComplete="name" placeholder="Enter your name" value={form.customer_name} onChange={e => update("customer_name", e.target.value)} /></label><label>Mobile number *<input required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} autoComplete="tel" placeholder="10-digit mobile number" value={form.customer_mobile} onChange={e => update("customer_mobile", e.target.value.replace(/\D/g, "").slice(0, 10))} /></label><label>Email address (optional)<input type="email" maxLength={160} autoComplete="email" placeholder="you@example.com" value={form.customer_email} onChange={e => update("customer_email", e.target.value)} /></label><label>Number of guests *<select required value={form.party_size} onChange={e => update("party_size", e.target.value)}>{Array.from({ length: 30 }, (_, i) => String(i + 1)).map(n => <option key={n} value={n}>{n} {n === "1" ? "Guest" : "Guests"}</option>)}</select></label><label>Preferred date *<input required type="date" min={today} value={form.reservation_date} onChange={e => update("reservation_date", e.target.value)} /></label><label>Preferred time *<input required type="time" value={form.reservation_time} onChange={e => update("reservation_time", e.target.value)} /></label>{occasions.length > 0 && <label>Occasion<select required value={form.occasion} onChange={e => update("occasion", e.target.value)}>{occasions.map(o => <option key={o.id} value={o.label}>{o.label}</option>)}</select></label>}{seating.length > 0 && <label>Seating preference<select required value={form.seating_preference} onChange={e => update("seating_preference", e.target.value)}>{seating.map(s => <option key={s.id} value={s.label}>{s.label}</option>)}</select></label>}<label className="booking-full">Special request / celebration details<textarea maxLength={500} rows={4} placeholder="Tell us about decorations, accessibility needs or other requests (optional)." value={form.notes} onChange={e => update("notes", e.target.value)} /></label></div>
      <div className="booking-consent">By submitting, you agree that the restaurant may contact you about this reservation. Please do not include sensitive personal information.</div><button className="booking-submit" type="submit" disabled={busy||optionsLoading||occasions.length===0||seating.length===0}>{busy ? "Sending request…" : "Request a table reservation  →"}</button>{message && <div className={`booking-result ${reference ? "success" : "failure"}`} role="status"><b>{reference ? "Request submitted" : "Please check"}</b><p>{message}</p>{reference && <small>Booking reference: {reference}</small>}</div>}<p className="booking-footnote">This is a table reservation request only. It does not place a food order and does not require scanning a table QR code.</p>
    </form></section><footer className="booking-footer"><span>✦ MY RESTAURANT</span><span>Good food. Good mood. © 2026</span><Link href="/">Back to homepage ↑</Link></footer>
  </main>;
}
