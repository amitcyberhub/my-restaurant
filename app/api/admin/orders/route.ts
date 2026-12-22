import { NextResponse } from "next/server";
import { classifyOrder } from "../../../../lib/analytics";
import { formatLocal } from "../../../../lib/dates";
import { ORDER_DETAIL_SELECT, normalizeOrder, type DetailedOrder } from "../../../../lib/queries";
import { applyOrderFilters } from "../../../../lib/order-filters";
import { parseRange } from "../../../../lib/range";
import { errorResponse, requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner only. Searchable, filterable, paginated order list with items and customer details.
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const sp = new URL(req.url).searchParams;
    const range = parseRange(sp);
    const pageSize = Math.min(100, Math.max(5, Number(sp.get("pageSize")) || 25));
    const page = Math.max(1, Math.floor(Number(sp.get("page")) || 1));

    let q: any = db.from("orders").select(ORDER_DETAIL_SELECT, { count: "exact" });
    if (range.fromIso) q = q.gte("created_at", range.fromIso);
    if (range.toExclusiveIso) q = q.lt("created_at", range.toExclusiveIso);
    q = applyOrderFilters(q, sp).order("created_at", { ascending: false }).order("id", { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);

    const { data, error, count } = await q;
    if (error) throw error;
    const orders = ((data ?? []) as any[]).map(normalizeOrder).map((o: DetailedOrder) => ({
      id: o.id, short_id: o.short_id, created_at: o.created_at, created_local: formatLocal(o.created_at),
      table_number: o.table_number, status: o.status, payment_status: o.payment_status, payment_method: o.payment_method,
      total: o.total, customer_name: o.customer_name, customer_mobile: o.customer_mobile,
      razorpay_payment_id: o.razorpay_payment_id, class: classifyOrder(o),
      items: o.items.map((i) => ({ name: i.name, quantity: i.quantity, unit_price: i.unit_price, line_total: Math.round(i.unit_price * i.quantity * 100) / 100 })),
    }));
    return NextResponse.json({ orders, total: count ?? orders.length, page, pageSize }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return errorResponse(e, "Could not load orders."); }
}
