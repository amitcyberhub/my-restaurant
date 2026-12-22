"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "../../lib/client-api";
import { addDays } from "../../lib/dates";
import { inr, pct } from "../../lib/format";
import { Chart } from "../charts";
import { Banner, Skeleton } from "../ui";

type Summary = { totalOrders: number; paidOrders: number; pendingOrders: number; cancelledOrders: number; refundedOrders: number; revenue: number; pendingAmount: number; cancelledAmount: number; refundedAmount: number; averageOrderValue: number; cashRevenue: number; onlineRevenue: number; paidButCancelled: number };
type Bucket = Summary & { key: string; label: string };
type Item = { menu_item_id: string; name: string; category: string | null; quantity: number; revenue: number; orders: number };
type Data = {
  meta: { today: string; month: string; monthLabel: string; prevMonthLabel: string; generatedAt: string; tz: string };
  today: Summary; month: Summary; prevMonth: Summary; prevMonthSamePeriod: Summary;
  comparison: { revenuePct: number | null; ordersPct: number | null; aovPct: number | null; revenuePctSamePeriod: number | null; ordersPctSamePeriod: number | null };
  daily: Bucket[]; monthly: Bucket[]; topItems: Item[];
};

type ItemRange = "month" | "today" | "7d" | "all";
const RANGE_LABEL: Record<ItemRange, string> = { month: "This month", today: "Today", "7d": "Last 7 days", all: "All time" };

function Delta({ v, suffix }: { v: number | null; suffix?: string }) {
  if (v === null) return <span className="delta delta-flat">no earlier data{suffix}</span>;
  const tone = v > 0 ? "up" : v < 0 ? "down" : "flat";
  return <span className={`delta delta-${tone}`}>{v > 0 ? "▲" : v < 0 ? "▼" : "•"} {Math.abs(v).toFixed(1)}%{suffix}</span>;
}

export default function Overview({ onOpen }: { onOpen: (s: string) => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [range, setRange] = useState<ItemRange>("month");
  const [items, setItems] = useState<Item[] | null>(null);

  const load = useCallback(async () => {
    try { setD(await api<Data>("/api/admin/analytics")); setErr(""); } catch (e: any) { setErr(e.message); }
  }, []);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 60000); return () => clearInterval(t); }, [load]);

  // Best sellers for the chosen period. "This month" comes with the overview; the rest use the report endpoint.
  useEffect(() => {
    if (!d) return;
    if (range === "month") { setItems(d.topItems); return; }
    const t = d.meta.today;
    const qs = range === "today" ? `from=${t}&to=${t}` : range === "7d" ? `from=${addDays(t, -6)}&to=${t}` : "";
    let alive = true;
    setItems(null);
    api<{ rows: Item[] }>(`/api/admin/reports?type=items&format=json&${qs}`).then((r) => alive && setItems(r.rows.slice(0, 10))).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, d?.meta.generatedAt]);

  if (err && !d) return <Banner kind="error">{err} <button className="link-btn" onClick={load}>Try again</button></Banner>;
  if (!d) return <div className="stack"><Skeleton h={190} /><Skeleton h={260} /><Skeleton h={260} /></div>;

  const t = d.today, m = d.month, top = (items ?? []).slice(0, 5), maxQty = Math.max(1, ...top.map((x) => x.quantity));

  return (
    <div className="stack">
      {err && <Banner kind="error" onClose={() => setErr("")}>{err}</Banner>}
      {d.month.paidButCancelled > 0 && (
        <Banner kind="info">{d.month.paidButCancelled} paid order{d.month.paidButCancelled === 1 ? " was" : "s were"} cancelled this month and not marked refunded. <button className="link-btn" onClick={() => onOpen("orders")}>Review in Orders</button></Banner>
      )}

      <section className="hero-card" aria-label="Today's sales">
        <div className="hero-main">
          <span className="hero-label">Today's sales</span>
          <div className="hero-number">{inr(t.revenue)}</div>
          <p className="hero-sub">{t.paidOrders === 0 ? "No paid orders yet today." : `from ${t.paidOrders} paid order${t.paidOrders === 1 ? "" : "s"} · average ${inr(t.averageOrderValue)}`}</p>
          <p className="hero-split">Cash {inr(t.cashRevenue)} · Online {inr(t.onlineRevenue)}</p>
        </div>
        <dl className="hero-stats">
          <div><dt>Total orders</dt><dd>{t.totalOrders}</dd></div>
          <div><dt>Paid</dt><dd>{t.paidOrders}</dd></div>
          <div><dt>Pending payment</dt><dd>{t.pendingOrders}<small>{inr(t.pendingAmount)}</small></dd></div>
          <div><dt>Cancelled</dt><dd>{t.cancelledOrders}</dd></div>
          <div><dt>Refunded</dt><dd>{t.refundedOrders}<small>{inr(t.refundedAmount)}</small></dd></div>
        </dl>
      </section>

      <section className="panel2 month-card" aria-label="This month">
        <div className="panel2-head"><h2>{d.meta.monthLabel}</h2><span className="muted">month to date</span></div>
        <div className="month-grid">
          <div className="metric"><span>Revenue</span><b>{inr(m.revenue)}</b><Delta v={d.comparison.revenuePct} suffix={` vs ${d.meta.prevMonthLabel}`} /></div>
          <div className="metric"><span>Orders</span><b>{m.totalOrders}</b><Delta v={d.comparison.ordersPct} suffix={` vs ${d.meta.prevMonthLabel}`} /></div>
          <div className="metric"><span>Average order value</span><b>{inr(m.averageOrderValue)}</b><Delta v={d.comparison.aovPct} suffix={` vs ${d.meta.prevMonthLabel}`} /></div>
        </div>
        <p className="month-foot">
          {d.meta.prevMonthLabel} in full: <b>{inr(d.prevMonth.revenue)}</b> from {d.prevMonth.totalOrders} orders.
          Same days last month: <b>{inr(d.prevMonthSamePeriod.revenue)}</b> (<Delta v={d.comparison.revenuePctSamePeriod} />).
        </p>
      </section>

      <div className="two-col">
        <section className="panel2" aria-label="Daily sales">
          <div className="panel2-head"><h2>Daily sales</h2><span className="muted">last 30 days</span></div>
          <Chart kind="area" data={d.daily.map((x) => ({ label: x.label, value: x.revenue, note: `${x.paidOrders} paid order${x.paidOrders === 1 ? "" : "s"}` }))} />
        </section>
        <section className="panel2" aria-label="Popular items">
          <div className="panel2-head">
            <h2>Best sellers</h2>
            <select className="mini-select" value={range} onChange={(e) => setRange(e.target.value as ItemRange)} aria-label="Best sellers period">
              {(Object.keys(RANGE_LABEL) as ItemRange[]).map((k) => <option key={k} value={k}>{RANGE_LABEL[k]}</option>)}
            </select>
          </div>
          {items === null ? <Skeleton h={200} /> : !top.length ? <p className="empty-note">No paid orders in this period yet.</p> : (
            <ol className="rank">
              {top.map((x, i) => (
                <li key={x.menu_item_id}>
                  <div className="rank-top">
                    <span className="rank-name"><b>{x.name}</b>{i === 0 && <em className="tag">Most sold</em>}</span>
                    <span className="rank-rev">{inr(x.revenue)}</span>
                  </div>
                  <div className="rank-bar"><i style={{ width: `${(x.quantity / maxQty) * 100}%` }} /></div>
                  <span className="rank-qty">{x.quantity} sold{x.category ? ` · ${x.category}` : ""}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section className="panel2" aria-label="Monthly sales">
        <div className="panel2-head"><h2>Monthly sales</h2><span className="muted">last 12 months</span></div>
        <Chart kind="bars" height={260} data={d.monthly.map((x) => ({ label: x.label.split(" ")[0], value: x.revenue, note: `${x.label} · ${x.paidOrders} paid order${x.paidOrders === 1 ? "" : "s"}` }))} />
      </section>
      <p className="muted fine">Sales count paid orders only. Pending, cancelled and refunded orders are shown separately and are never added to revenue. Times use the restaurant time zone ({d.meta.tz}).</p>
    </div>
  );
}
