"use client";
import { useCallback, useEffect, useState } from "react";
import { api, downloadFile } from "../../lib/client-api";
import { addDays, addMonths } from "../../lib/dates";
import { inr } from "../../lib/format";
import { Chart } from "../charts";
import { Banner, Skeleton } from "../ui";

type Summary = { totalOrders: number; paidOrders: number; pendingOrders: number; cancelledOrders: number; refundedOrders: number; revenue: number; refundedAmount: number; averageOrderValue: number };
type Bucket = Summary & { key: string; label: string };
type ItemRow = { menu_item_id: string; name: string; category: string | null; quantity: number; revenue: number; orders: number; averagePrice: number };
type Preset = "today" | "7d" | "month" | "lastmonth" | "custom";

function Totals({ s }: { s: Summary }) {
  return (
    <tr className="total-row">
      <td>Total</td><td className="num">{s.totalOrders}</td><td className="num">{s.paidOrders}</td><td className="num">{s.pendingOrders}</td><td className="num">{s.cancelledOrders}</td><td className="num">{s.refundedOrders}</td>
      <td className="num">{inr(s.revenue)}</td><td className="num">{inr(s.averageOrderValue)}</td>
    </tr>
  );
}
const HEAD = (first: string) => (
  <thead><tr><th>{first}</th><th className="num">Orders</th><th className="num">Paid</th><th className="num">Pending</th><th className="num">Cancelled</th><th className="num">Refunded</th><th className="num">Revenue</th><th className="num">Avg order</th></tr></thead>
);

export default function ReportsPanel({ today }: { today: string }) {
  const month = today.slice(0, 7);
  const [preset, setPreset] = useState<Preset>("month");
  const [cFrom, setCFrom] = useState(today), [cTo, setCTo] = useState(today);
  const [err, setErr] = useState("");
  const [daily, setDaily] = useState<{ rows: Bucket[]; totals: Summary } | null>(null);
  const [monthly, setMonthly] = useState<{ rows: Bucket[]; totals: Summary } | null>(null);
  const [items, setItems] = useState<{ rows: ItemRow[]; totals: { quantity: number; revenue: number; orders: number } } | null>(null);

  const range = (() => {
    switch (preset) {
      case "today": return { from: today, to: today };
      case "7d": return { from: addDays(today, -6), to: today };
      case "month": return { from: `${month}-01`, to: today };
      case "lastmonth": { const lm = addMonths(month, -1); return { from: `${lm}-01`, to: addDays(`${month}-01`, -1) }; }
      default: return { from: cFrom, to: cTo };
    }
  })();
  const valid = !!range.from && !!range.to && range.from <= range.to;
  const qs = `from=${range.from}&to=${range.to}`;

  const load = useCallback(async () => {
    if (!valid) return;
    setDaily(null); setItems(null); setErr("");
    try {
      const [d, it] = await Promise.all([api(`/api/admin/reports?type=daily&format=json&${qs}`), api(`/api/admin/reports?type=items&format=json&${qs}`)]);
      setDaily(d); setItems(it);
    } catch (e: any) { setErr(e.message); }
  }, [qs, valid]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api("/api/admin/reports?type=monthly&format=json").then(setMonthly).catch((e) => setErr(e.message)); }, []);

  const dl = (path: string) => downloadFile(path).catch((e) => setErr(e.message));

  return (
    <div className="stack">
      {err && <Banner kind="error" onClose={() => setErr("")}>{err}</Banner>}

      <section className="panel2">
        <div className="panel2-head"><h2>Report period</h2><span className="muted">{valid ? `${range.from} to ${range.to}` : "Pick a valid date range"}</span></div>
        <div className="seg" role="tablist" aria-label="Report period">
          {([["today", "Today"], ["7d", "Last 7 days"], ["month", "This month"], ["lastmonth", "Last month"], ["custom", "Custom"]] as [Preset, string][]).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={preset === k} className={preset === k ? "on" : ""} onClick={() => setPreset(k)}>{label}</button>
          ))}
        </div>
        {preset === "custom" && (
          <div className="filters" style={{ marginTop: 14 }}>
            <div><label htmlFor="r-from">From</label><input id="r-from" type="date" value={cFrom} max={cTo} onChange={(e) => setCFrom(e.target.value)} /></div>
            <div><label htmlFor="r-to">To</label><input id="r-to" type="date" value={cTo} min={cFrom} onChange={(e) => setCTo(e.target.value)} /></div>
          </div>
        )}
      </section>

      <section className="panel2">
        <div className="panel2-head">
          <h2>Daily sales report</h2>
          <button className="btn-outline" disabled={!valid} onClick={() => dl(`/api/admin/reports?type=daily&format=csv&${qs}`)}>Download CSV</button>
        </div>
        {!daily ? <Skeleton h={240} /> : (
          <>
            <Chart kind="bars" height={210} data={daily.rows.map((r) => ({ label: r.label, value: r.revenue, note: `${r.paidOrders} paid` }))} />
            <div className="table-wrap">
              <table className="tbl tbl-tight">
                {HEAD("Date")}
                <tbody>{daily.rows.map((r) => <tr key={r.key}><td>{r.key}</td><td className="num">{r.totalOrders}</td><td className="num">{r.paidOrders}</td><td className="num">{r.pendingOrders}</td><td className="num">{r.cancelledOrders}</td><td className="num">{r.refundedOrders}</td><td className="num"><b>{inr(r.revenue)}</b></td><td className="num">{inr(r.averageOrderValue)}</td></tr>)}
                  <Totals s={daily.totals} /></tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="panel2">
        <div className="panel2-head">
          <h2>Monthly sales report</h2>
          <button className="btn-outline" onClick={() => dl("/api/admin/reports?type=monthly&format=csv")}>Download CSV</button>
        </div>
        <p className="muted fine" style={{ marginTop: -6 }}>Last 12 months.</p>
        {!monthly ? <Skeleton h={200} /> : (
          <div className="table-wrap">
            <table className="tbl tbl-tight">
              {HEAD("Month")}
              <tbody>{monthly.rows.map((r) => <tr key={r.key}><td>{r.label}</td><td className="num">{r.totalOrders}</td><td className="num">{r.paidOrders}</td><td className="num">{r.pendingOrders}</td><td className="num">{r.cancelledOrders}</td><td className="num">{r.refundedOrders}</td><td className="num"><b>{inr(r.revenue)}</b></td><td className="num">{inr(r.averageOrderValue)}</td></tr>)}
                <Totals s={monthly.totals} /></tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel2">
        <div className="panel2-head">
          <h2>Item-wise sales</h2>
          <button className="btn-outline" disabled={!valid} onClick={() => dl(`/api/admin/reports?type=items&format=csv&${qs}`)}>Download CSV</button>
        </div>
        {!items ? <Skeleton h={200} /> : (
          <div className="table-wrap">
            <table className="tbl tbl-tight">
              <thead><tr><th>Item</th><th>Category</th><th className="num">Qty sold</th><th className="num">Revenue</th><th className="num">Orders</th><th className="num">Avg price</th></tr></thead>
              <tbody>
                {items.rows.map((x) => <tr key={x.menu_item_id}><td><b>{x.name}</b></td><td>{x.category || "—"}</td><td className="num">{x.quantity}</td><td className="num">{inr(x.revenue)}</td><td className="num">{x.orders}</td><td className="num">{inr(x.averagePrice)}</td></tr>)}
                {!items.rows.length && <tr><td colSpan={6}><p className="empty-note">No paid orders in this period.</p></td></tr>}
                {!!items.rows.length && <tr className="total-row"><td colSpan={2}>Total</td><td className="num">{items.totals.quantity}</td><td className="num">{inr(items.totals.revenue)}</td><td className="num">{items.totals.orders}</td><td /></tr>}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel2">
        <div className="panel2-head"><h2>Order history</h2></div>
        <p className="muted">Every order with customer, items, total, payment method and payment status. Use the Orders screen first if you want to filter by payment or status.</p>
        <div className="row-gap">
          <button className="btn-outline" disabled={!valid} onClick={() => dl(`/api/admin/reports?type=orders&format=csv&${qs}`)}>Download selected period</button>
          <button className="btn-outline" onClick={() => dl("/api/admin/reports?type=orders&format=csv")}>Download complete history</button>
        </div>
      </section>
    </div>
  );
}
