// Pure sales calculations (no database access) so they can be unit-tested.
//
// Every order falls in exactly ONE class, checked in this order:
//   refunded  -> payment_status = 'refunded'
//   cancelled -> status = 'cancelled' OR payment_status = 'failed'
//   paid      -> payment_status = 'paid'            (this is the ONLY class that counts as sales)
//   pending   -> everything else (cash not yet received / online payment not completed)
// So: totalOrders = paid + pending + cancelled + refunded, always.
import { eachDay, eachMonth, labelDay, labelMonth, dateKey, monthKeyOf } from "./dates";

export type OrderClass = "paid" | "pending" | "cancelled" | "refunded";

export type OrderItemRow = { menu_item_id: string; name: string; category: string | null; quantity: number; unit_price: number };
export type OrderRow = {
  id: string;
  total: number | string;
  status: string;
  payment_status: string;
  payment_method?: string | null;
  created_at: string;
  items?: OrderItemRow[];
};

export const toPaise = (v: unknown) => Math.round(Number(v || 0) * 100);
const rupees = (paise: number) => paise / 100;

export function classifyOrder(o: Pick<OrderRow, "status" | "payment_status">): OrderClass {
  if (o.payment_status === "refunded") return "refunded";
  if (o.status === "cancelled" || o.payment_status === "failed") return "cancelled";
  if (o.payment_status === "paid") return "paid";
  return "pending";
}

export type Summary = {
  totalOrders: number;
  paidOrders: number;
  pendingOrders: number;
  cancelledOrders: number;
  refundedOrders: number;
  revenue: number; // paid orders only, in rupees
  pendingAmount: number;
  cancelledAmount: number;
  refundedAmount: number;
  averageOrderValue: number; // revenue / paid orders
  cashRevenue: number;
  onlineRevenue: number;
  paidButCancelled: number; // money was taken but order was cancelled: needs a refund decision
};

export function summarize(orders: Pick<OrderRow, "total" | "status" | "payment_status" | "payment_method">[]): Summary {
  let paid = 0, pending = 0, cancelled = 0, refunded = 0;
  let revenue = 0, pendingAmt = 0, cancelledAmt = 0, refundedAmt = 0, cash = 0, online = 0, paidCancelled = 0;
  for (const o of orders) {
    const p = toPaise(o.total);
    switch (classifyOrder(o)) {
      case "paid":
        paid++; revenue += p;
        if (o.payment_method === "cash") cash += p; else online += p;
        break;
      case "pending": pending++; pendingAmt += p; break;
      case "refunded": refunded++; refundedAmt += p; break;
      case "cancelled":
        cancelled++; cancelledAmt += p;
        if (o.payment_status === "paid") paidCancelled++;
        break;
    }
  }
  return {
    totalOrders: orders.length,
    paidOrders: paid,
    pendingOrders: pending,
    cancelledOrders: cancelled,
    refundedOrders: refunded,
    revenue: rupees(revenue),
    pendingAmount: rupees(pendingAmt),
    cancelledAmount: rupees(cancelledAmt),
    refundedAmount: rupees(refundedAmt),
    averageOrderValue: paid ? rupees(Math.round(revenue / paid)) : 0,
    cashRevenue: rupees(cash),
    onlineRevenue: rupees(online),
    paidButCancelled: paidCancelled,
  };
}

export type Bucket = Summary & { key: string; label: string };

export function bucketByDay(orders: OrderRow[], from: string, to: string, tz?: string): Bucket[] {
  const map = new Map<string, OrderRow[]>();
  for (const o of orders) {
    const k = dateKey(new Date(o.created_at), tz);
    if (k < from || k > to) continue;
    (map.get(k) ?? map.set(k, []).get(k)!).push(o);
  }
  return eachDay(from, to).map((k) => ({ key: k, label: labelDay(k), ...summarize(map.get(k) ?? []) }));
}

export function bucketByMonth(orders: OrderRow[], fromMonth: string, toMonth: string, tz?: string): Bucket[] {
  const map = new Map<string, OrderRow[]>();
  for (const o of orders) {
    const k = monthKeyOf(new Date(o.created_at), tz);
    if (k < fromMonth || k > toMonth) continue;
    (map.get(k) ?? map.set(k, []).get(k)!).push(o);
  }
  return eachMonth(fromMonth, toMonth).map((k) => ({ key: k, label: labelMonth(k), ...summarize(map.get(k) ?? []) }));
}

export type ItemStat = { menu_item_id: string; name: string; category: string | null; quantity: number; revenue: number; orders: number; averagePrice: number };

/** Item-wise sales. Only PAID orders count (same rule as revenue), so item totals add up to revenue. */
export function itemStats(orders: OrderRow[]): ItemStat[] {
  const m = new Map<string, { name: string; category: string | null; qty: number; paise: number; orders: Set<string> }>();
  for (const o of orders) {
    if (classifyOrder(o) !== "paid") continue;
    for (const it of o.items ?? []) {
      const e = m.get(it.menu_item_id) ?? { name: it.name, category: it.category, qty: 0, paise: 0, orders: new Set<string>() };
      e.qty += it.quantity;
      e.paise += toPaise(it.unit_price) * it.quantity;
      e.orders.add(o.id);
      m.set(it.menu_item_id, e);
    }
  }
  return [...m.entries()]
    .map(([id, e]) => ({
      menu_item_id: id, name: e.name, category: e.category, quantity: e.qty, revenue: rupees(e.paise), orders: e.orders.size,
      averagePrice: e.qty ? rupees(Math.round(e.paise / e.qty)) : 0,
    }))
    .sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue || a.name.localeCompare(b.name));
}

/** % change from previous to current. null means "no previous value to compare with". */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return current ? null : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
