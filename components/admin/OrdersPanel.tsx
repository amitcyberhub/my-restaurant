"use client";
import { useCallback, useEffect, useState } from "react";
import { api, downloadFile } from "../../lib/client-api";
import { canPerform } from "../../lib/permissions";
import { inr } from "../../lib/format";
import { Banner, METHOD_LABEL, Modal, PAYMENT_LABEL, Pill, Skeleton, STATUS_LABEL } from "../ui";

type Order = {
  id: string; short_id: string; created_local: string; table_number: number; status: string; payment_status: string; payment_method: string;
  total: number; customer_name: string | null; customer_mobile: string | null; razorpay_payment_id: string | null; class: string;
  items: { name: string; quantity: number; unit_price: number; line_total: number }[];
};
type Resp = { orders: Order[]; total: number; page: number; pageSize: number };

const PAGE = 25;

export default function OrdersPanel({ role }: { role: string }) {
  const [q, setQ] = useState(""), [dq, setDq] = useState("");
  const [from, setFrom] = useState(""), [to, setTo] = useState("");
  const [payment, setPayment] = useState("all"), [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Resp | null>(null);
  const [err, setErr] = useState(""), [note, setNote] = useState("");
  const [open, setOpen] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setDq(q); setPage(1); }, 350); return () => clearTimeout(t); }, [q]);

  const params = useCallback((extra: Record<string, string> = {}) => {
    const p = new URLSearchParams();
    if (dq.trim()) p.set("q", dq.trim());
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    if (payment !== "all") p.set("payment", payment);
    if (status !== "all") p.set("status", status);
    for (const [k, v] of Object.entries(extra)) p.set(k, v);
    return p.toString();
  }, [dq, from, to, payment, status]);

  const load = useCallback(async () => {
    try { setData(await api<Resp>(`/api/admin/orders?${params({ page: String(page), pageSize: String(PAGE) })}`)); setErr(""); }
    catch (e: any) { setErr(e.message); }
  }, [params, page]);
  useEffect(() => { load(); }, [load]);

  async function act(o: Order, action: "cancelled" | "mark_refunded") {
    const text = action === "cancelled" ? "Cancel this order?" : "Mark this order as refunded? Do the actual refund in Razorpay or hand back the cash first. This only updates your records.";
    if (!confirm(text)) return;
    setBusy(true);
    try { await api(`/api/orders/${o.id}/status`, { method: "PATCH", json: { status: action } }); setNote(action === "cancelled" ? "Order cancelled." : "Order marked as refunded."); setOpen(null); await load(); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  const clear = () => { setQ(""); setDq(""); setFrom(""); setTo(""); setPayment("all"); setStatus("all"); setPage(1); };
  const filtered = !!(dq || from || to || payment !== "all" || status !== "all");

  return (
    <div className="stack">
      {err && <Banner kind="error" onClose={() => setErr("")}>{err}</Banner>}
      {note && <Banner kind="ok" onClose={() => setNote("")}>{note}</Banner>}
      <section className="panel2">
        <form className="filters" onSubmit={(e) => e.preventDefault()}>
          <div className="f-grow"><label htmlFor="o-q">Search</label><input id="o-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Order number, customer name or mobile" /></div>
          <div><label htmlFor="o-from">From</label><input id="o-from" type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></div>
          <div><label htmlFor="o-to">To</label><input id="o-to" type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></div>
          <div><label htmlFor="o-pay">Payment</label>
            <select id="o-pay" value={payment} onChange={(e) => { setPayment(e.target.value); setPage(1); }}>
              <option value="all">All payments</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option>
            </select></div>
          <div><label htmlFor="o-st">Order status</label>
            <select id="o-st" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
              <option value="all">All statuses</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></div>
          <div className="f-actions">
            {filtered && <button type="button" className="btn-quiet" onClick={clear}>Clear filters</button>}
            <button type="button" className="btn-outline" onClick={() => downloadFile(`/api/admin/reports?type=orders&format=csv&${params()}`).catch((e) => setErr(e.message))}>Download CSV</button>
          </div>
        </form>
      </section>

      <section className="panel2 flush">
        {!data ? <div style={{ padding: 18 }}><Skeleton h={280} /></div> : (
          <>
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>Order</th><th>Placed</th><th>Customer</th><th>Table</th><th className="num">Items</th><th className="num">Total</th><th>Payment</th><th>Status</th></tr></thead>
                <tbody>
                  {data.orders.map((o) => (
                    <tr key={o.id} tabIndex={0} className="clickable" onClick={() => setOpen(o)} onKeyDown={(e) => e.key === "Enter" && setOpen(o)}>
                      <td><b>#{o.short_id}</b></td>
                      <td>{o.created_local}</td>
                      <td>{o.customer_name || "—"}<small className="sub">{o.customer_mobile || ""}</small></td>
                      <td>{o.table_number}</td>
                      <td className="num">{o.items.reduce((s, i) => s + i.quantity, 0)}</td>
                      <td className="num"><b>{inr(o.total)}</b></td>
                      <td><Pill tone={o.payment_status === "failed" ? "cancelled" : o.payment_status}>{PAYMENT_LABEL[o.payment_status]}</Pill><small className="sub">{METHOD_LABEL[o.payment_method] || o.payment_method}</small></td>
                      <td>{STATUS_LABEL[o.status] || o.status}</td>
                    </tr>
                  ))}
                  {!data.orders.length && <tr><td colSpan={8}><p className="empty-note">{filtered ? "No orders match these filters." : "No orders yet. Orders placed from table QR codes will appear here."}</p></td></tr>}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="muted">{data.total ? `${(page - 1) * PAGE + 1}–${Math.min(page * PAGE, data.total)} of ${data.total} orders` : "0 orders"}</span>
              <span><button className="btn-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</button> <button className="btn-outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</button></span>
            </div>
          </>
        )}
      </section>

      {open && (
        <Modal title={`Order #${open.short_id}`} onClose={() => setOpen(null)}>
          <div className="detail-grid">
            <div><span>Placed</span><b>{open.created_local}</b></div>
            <div><span>Table</span><b>{open.table_number}</b></div>
            <div><span>Customer</span><b>{open.customer_name || "—"}</b></div>
            <div><span>Mobile</span><b>{open.customer_mobile || "—"}</b></div>
            <div><span>Payment method</span><b>{METHOD_LABEL[open.payment_method] || open.payment_method}</b></div>
            <div><span>Payment status</span><b><Pill tone={open.payment_status === "failed" ? "cancelled" : open.payment_status}>{PAYMENT_LABEL[open.payment_status]}</Pill></b></div>
            <div><span>Order status</span><b>{STATUS_LABEL[open.status] || open.status}</b></div>
            {open.razorpay_payment_id && <div><span>Razorpay payment</span><b className="mono">{open.razorpay_payment_id}</b></div>}
          </div>
          <table className="tbl tbl-tight">
            <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Price</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {open.items.map((i, k) => <tr key={k}><td>{i.name}</td><td className="num">{i.quantity}</td><td className="num">{inr(i.unit_price)}</td><td className="num">{inr(i.line_total)}</td></tr>)}
              <tr className="total-row"><td colSpan={3}>Total bill</td><td className="num">{inr(open.total)}</td></tr>
            </tbody>
          </table>
          {open.class !== "paid" && <p className="muted fine">This order is counted as <b>{open.class}</b>, so it is not included in sales.</p>}
          <div className="modal-actions">
            {canPerform(role, "cancelled", open).ok && <button className="btn-danger" disabled={busy} onClick={() => act(open, "cancelled")}>Cancel order</button>}
            {canPerform(role, "mark_refunded", open).ok && <button className="btn-outline" disabled={busy} onClick={() => act(open, "mark_refunded")}>Mark as refunded</button>}
            <button className="btn-quiet" onClick={() => setOpen(null)}>Close</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
