import { NextResponse } from "next/server";
import { bucketByDay, bucketByMonth, classifyOrder, itemStats, summarize, type Bucket } from "../../../../lib/analytics";
import { toCsv } from "../../../../lib/csv";
import { addMonths, dateKey, formatLocalIso, monthKeyOf, startOfMonth, TZ } from "../../../../lib/dates";
import { applyOrderFilters } from "../../../../lib/order-filters";
import { fetchOrdersDetailed, fetchOrdersLight } from "../../../../lib/queries";
import { daysBetween, MAX_BUCKET_DAYS, parseRange } from "../../../../lib/range";
import { errorResponse, HttpError, logActivity, requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const money = (n: number | string) => (Math.round(Number(n) * 100) / 100).toFixed(2);

const BUCKET_HEADERS = ["Total Orders", "Paid Orders", "Pending Payment Orders", "Cancelled Orders", "Refunded Orders", "Revenue (INR)", "Refunded Amount (INR)", "Average Order Value (INR)", "Cash Revenue (INR)", "Online Revenue (INR)"];
const bucketCells = (b: Omit<Bucket, "key" | "label">) => [b.totalOrders, b.paidOrders, b.pendingOrders, b.cancelledOrders, b.refundedOrders, money(b.revenue), money(b.refundedAmount), money(b.averageOrderValue), money(b.cashRevenue), money(b.onlineRevenue)];

function csvResponse(csv: string, filename: string) {
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
}

// Owner only. type = daily | monthly | items | orders ; format = json (on-screen tables) | csv (download).
// The CSV and the on-screen table come from the same calculation, so they always match.
export async function GET(req: Request) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const sp = new URL(req.url).searchParams;
    const type = sp.get("type") || "";
    const format = sp.get("format") === "csv" ? "csv" : "json";
    const today = dateKey(new Date()), month = monthKeyOf(new Date());
    const span = (r: { from: string | null; to: string | null }) => `${r.from ?? "start"}_to_${r.to ?? today}`;

    if (type === "daily") {
      const r = parseRange(sp, { from: `${month}-01`, to: today });
      if (daysBetween(r.from!, r.to!) > MAX_BUCKET_DAYS) throw new HttpError(400, `Choose a range of at most ${MAX_BUCKET_DAYS} days.`);
      const orders = await fetchOrdersLight(db, r.fromIso!, r.toExclusiveIso!);
      const rows = bucketByDay(orders, r.from!, r.to!);
      const totals = summarize(orders);
      if (format === "csv") {
        await logActivity(db, { user_id: user.id, action: "report_downloaded", details: { type, from: r.from, to: r.to } });
        return csvResponse(toCsv(["Date", ...BUCKET_HEADERS], rows.map((b) => [b.key, ...bucketCells(b)])), `my-restaurant-daily-sales_${span(r)}.csv`);
      }
      return NextResponse.json({ type, from: r.from, to: r.to, rows, totals });
    }

    if (type === "monthly") {
      const r = parseRange(sp, { from: `${addMonths(month, -11)}-01`, to: today });
      const fromMonth = r.from!.slice(0, 7), toMonth = r.to!.slice(0, 7);
      if (daysBetween(r.from!, r.to!) > 3700) throw new HttpError(400, "Choose a range of at most 10 years.");
      const orders = await fetchOrdersLight(db, startOfMonth(fromMonth).toISOString(), r.toExclusiveIso!);
      const rows = bucketByMonth(orders, fromMonth, toMonth);
      const totals = summarize(orders.filter((o) => { const m = monthKeyOf(new Date(o.created_at)); return m >= fromMonth && m <= toMonth; }));
      if (format === "csv") {
        await logActivity(db, { user_id: user.id, action: "report_downloaded", details: { type, from: fromMonth, to: toMonth } });
        return csvResponse(toCsv(["Month", ...BUCKET_HEADERS], rows.map((b) => [b.key, ...bucketCells(b)])), `my-restaurant-monthly-sales_${fromMonth}_to_${toMonth}.csv`);
      }
      return NextResponse.json({ type, from: fromMonth, to: toMonth, rows, totals });
    }

    if (type === "items") {
      const r = parseRange(sp);
      const orders = await fetchOrdersDetailed(db, r.fromIso, r.toExclusiveIso, (q) => q.eq("payment_status", "paid").neq("status", "cancelled"));
      const rows = itemStats(orders);
      const totals = { quantity: rows.reduce((s, x) => s + x.quantity, 0), revenue: Math.round(rows.reduce((s, x) => s + x.revenue * 100, 0)) / 100, orders: new Set(orders.map((o) => o.id)).size };
      if (format === "csv") {
        await logActivity(db, { user_id: user.id, action: "report_downloaded", details: { type, from: r.from, to: r.to } });
        const share = (rev: number) => (totals.revenue ? Math.round((rev / totals.revenue) * 10000) / 100 : 0);
        return csvResponse(
          toCsv(["Item", "Category", "Quantity Sold", "Revenue (INR)", "Orders Containing Item", "Average Selling Price (INR)", "Share of Item Revenue (%)"],
            rows.map((x) => [x.name, x.category ?? "", x.quantity, money(x.revenue), x.orders, money(x.averagePrice), share(x.revenue)])),
          `my-restaurant-item-wise-sales_${span(r)}.csv`);
      }
      return NextResponse.json({ type, from: r.from, to: r.to, rows, totals });
    }

    if (type === "orders") {
      if (format !== "csv") throw new HttpError(400, "Use /api/admin/orders to browse orders on screen. This report is a CSV download.");
      const r = parseRange(sp);
      const orders = await fetchOrdersDetailed(db, r.fromIso, r.toExclusiveIso, (q) => applyOrderFilters(q, sp));
      await logActivity(db, { user_id: user.id, action: "report_downloaded", details: { type, from: r.from, to: r.to, rows: orders.length } });
      const rows = orders.map((o) => [
        o.id, o.short_id, formatLocalIso(o.created_at), o.table_number, o.customer_name ?? "", o.customer_mobile ?? "",
        o.items.map((i) => `${i.quantity} x ${i.name}`).join("; "), o.items.reduce((s, i) => s + i.quantity, 0), money(o.total),
        o.payment_method ?? "", o.payment_status, o.status, classifyOrder(o), o.razorpay_order_id ?? "", o.razorpay_payment_id ?? "",
      ]);
      return csvResponse(
        toCsv([`Order ID`, "Order No", `Placed At (${TZ})`, "Table", "Customer Name", "Customer Mobile", "Items", "Item Count", "Total (INR)", "Payment Method", "Payment Status", "Order Status", "Counted As", "Razorpay Order ID", "Razorpay Payment ID"], rows),
        `my-restaurant-order-history_${span(r)}.csv`);
    }

    throw new HttpError(400, "type must be one of: daily, monthly, items, orders.");
  } catch (e) { return errorResponse(e, "Could not build the report."); }
}
