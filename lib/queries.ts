import type { adminDb } from "./server-auth";
import type { OrderRow, OrderItemRow } from "./analytics";

type Db = ReturnType<typeof adminDb>;

/** Supabase returns at most 1000 rows per request. This walks every page so totals are never silently cut off. */
export async function fetchAllPages<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, pageSize = 1000, maxRows = 200000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await build(from, from + pageSize - 1);
    if (error) throw error;
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) break;
  }
  return out;
}

/** Lightweight rows (no items) for totals and charts. `toExclusive` is an ISO instant. */
export async function fetchOrdersLight(db: Db, fromIso: string, toExclusiveIso: string): Promise<OrderRow[]> {
  const rows = await fetchAllPages<any>((a, b) =>
    db.from("orders").select("id,total,status,payment_status,payment_method,created_at")
      .gte("created_at", fromIso).lt("created_at", toExclusiveIso)
      .order("created_at", { ascending: true }).order("id", { ascending: true }).range(a, b));
  return rows.map((r) => ({ ...r, total: Number(r.total) }));
}

export type DetailedOrder = OrderRow & {
  table_number: number; customer_name: string | null; customer_mobile: string | null;
  razorpay_order_id: string | null; razorpay_payment_id: string | null; short_id: string; items: OrderItemRow[];
};

export const ORDER_DETAIL_SELECT =
  "id,short_id,table_number,total,status,payment_status,payment_method,customer_name,customer_mobile,razorpay_order_id,razorpay_payment_id,created_at,order_items(menu_item_id,quantity,unit_price,menu_items(name,category))";

export function normalizeOrder(r: any): DetailedOrder {
  const items: OrderItemRow[] = (r.order_items ?? []).map((x: any) => {
    const mi = Array.isArray(x.menu_items) ? x.menu_items[0] : x.menu_items;
    return { menu_item_id: x.menu_item_id, name: mi?.name ?? "Deleted menu item", category: mi?.category ?? null, quantity: Number(x.quantity), unit_price: Number(x.unit_price) };
  });
  const { order_items: _omit, ...rest } = r;
  return { ...rest, total: Number(r.total), items };
}

/** Orders with their items. `toExclusiveIso` may be null for "no upper limit". */
export async function fetchOrdersDetailed(db: Db, fromIso: string | null, toExclusiveIso: string | null, extra?: (q: any) => any): Promise<DetailedOrder[]> {
  const rows = await fetchAllPages<any>((a, b) => {
    let q: any = db.from("orders").select(ORDER_DETAIL_SELECT);
    if (fromIso) q = q.gte("created_at", fromIso);
    if (toExclusiveIso) q = q.lt("created_at", toExclusiveIso);
    if (extra) q = extra(q);
    return q.order("created_at", { ascending: true }).order("id", { ascending: true }).range(a, b);
  }, 500);
  return rows.map(normalizeOrder);
}
