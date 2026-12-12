import { test } from "node:test";
import assert from "node:assert/strict";
import { bucketByDay, bucketByMonth, classifyOrder, itemStats, percentChange, summarize, type OrderRow } from "../lib/analytics";
import { addDays, addMonths, dateKey, formatLocalIso, monthKeyOf, startOfDay, startOfMonth } from "../lib/dates";
import { csvCell, toCsv } from "../lib/csv";
import { canPerform } from "../lib/permissions";

const o = (id: string, total: number, status: string, payment_status: string, payment_method = "cash", created_at = "2026-12-09T06:00:00Z", items: OrderRow["items"] = []): OrderRow => ({ id, total, status, payment_status, payment_method, created_at, items });

test("every order is in exactly one class and totals add up", () => {
  const orders = [
    o("1", 100, "delivered", "paid"), o("2", 250.5, "new", "paid", "razorpay"),
    o("3", 80, "awaiting_cash", "pending"), o("4", 60, "pending_payment", "pending", "razorpay"),
    o("5", 40, "cancelled", "pending"), o("6", 90, "cancelled", "failed", "razorpay"),
    o("7", 300, "cancelled", "refunded", "razorpay"), o("8", 120, "cancelled", "paid"),
  ];
  const s = summarize(orders);
  assert.equal(s.totalOrders, 8);
  assert.equal(s.paidOrders, 2);
  assert.equal(s.pendingOrders, 2);
  assert.equal(s.cancelledOrders, 3); // pending+cancelled, failed, paid+cancelled
  assert.equal(s.refundedOrders, 1);
  assert.equal(s.paidOrders + s.pendingOrders + s.cancelledOrders + s.refundedOrders, s.totalOrders);
  assert.equal(s.revenue, 350.5);          // only the two paid, not cancelled/refunded/pending
  assert.equal(s.pendingAmount, 140);
  assert.equal(s.refundedAmount, 300);
  assert.equal(s.averageOrderValue, 175.25);
  assert.equal(s.cashRevenue, 100);
  assert.equal(s.onlineRevenue, 250.5);
  assert.equal(s.paidButCancelled, 1);     // flagged for a refund decision
});

test("no floating point drift with paise", () => {
  const s = summarize(Array.from({ length: 10 }, (_, i) => o(String(i), 0.1, "delivered", "paid")));
  assert.equal(s.revenue, 1);
});

test("empty data gives zeros, not NaN", () => {
  const s = summarize([]);
  assert.equal(s.revenue, 0); assert.equal(s.averageOrderValue, 0); assert.equal(s.totalOrders, 0);
  assert.equal(percentChange(0, 0), 0); assert.equal(percentChange(5, 0), null); assert.equal(percentChange(150, 100), 50); assert.equal(percentChange(50, 100), -50);
});

test("classifyOrder priority: refunded beats cancelled beats paid", () => {
  assert.equal(classifyOrder({ status: "cancelled", payment_status: "refunded" }), "refunded");
  assert.equal(classifyOrder({ status: "cancelled", payment_status: "paid" }), "cancelled");
  assert.equal(classifyOrder({ status: "new", payment_status: "failed" }), "cancelled");
});

test("Asia/Kolkata day boundaries (a 11:45 PM IST order belongs to that IST day, not the next UTC day)", () => {
  // 2026-12-09 23:45 IST = 2026-12-09 18:15 UTC ; 2026-12-10 00:10 IST = 2026-12-09 18:40 UTC
  assert.equal(dateKey(new Date("2026-12-09T18:15:00Z"), "Asia/Kolkata"), "2026-12-09");
  assert.equal(dateKey(new Date("2026-12-09T18:40:00Z"), "Asia/Kolkata"), "2026-12-10");
  assert.equal(startOfDay("2026-12-10", "Asia/Kolkata").toISOString(), "2026-12-09T18:30:00.000Z");
  assert.equal(startOfMonth("2026-12", "Asia/Kolkata").toISOString(), "2026-11-30T18:30:00.000Z");
  assert.equal(monthKeyOf(new Date("2026-11-30T19:00:00Z"), "Asia/Kolkata"), "2026-12"); // 1 Dec 00:30 IST
  assert.equal(formatLocalIso("2026-12-09T18:15:00Z", "Asia/Kolkata"), "2026-12-10 ".replace("10", "09") + "23:45:00");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01"); assert.equal(addMonths("2026-01", -2), "2025-11");
});

test("daily/monthly buckets are zero-filled and use local dates", () => {
  const orders = [
    o("a", 100, "delivered", "paid", "cash", "2026-12-09T18:15:00Z"), // 9 Dec IST
    o("b", 200, "delivered", "paid", "cash", "2026-12-09T18:40:00Z"), // 10 Dec IST
    o("c", 50, "cancelled", "pending", "cash", "2026-12-10T05:00:00Z"),
    o("d", 70, "delivered", "paid", "cash", "2026-11-30T19:00:00Z"),  // 1 Dec 00:30 IST
  ];
  const days = bucketByDay(orders, "2026-12-08", "2026-12-11", "Asia/Kolkata");
  assert.deepEqual(days.map((d) => [d.key, d.totalOrders, d.revenue]), [["2026-12-08", 0, 0], ["2026-12-09", 1, 100], ["2026-12-10", 2, 200], ["2026-12-11", 0, 0]]);
  assert.equal(days[2].cancelledOrders, 1);
  const months = bucketByMonth(orders, "2026-11", "2026-12", "Asia/Kolkata");
  assert.deepEqual(months.map((m) => [m.key, m.revenue]), [["2026-11", 0], ["2026-12", 370]]);
});

test("item-wise sales count only paid orders and sum to revenue", () => {
  const a = { menu_item_id: "m1", name: "Biryani", category: "Mains", unit_price: 180 };
  const b = { menu_item_id: "m2", name: "Dosa", category: "Starters", unit_price: 100 };
  const orders = [
    o("1", 460, "delivered", "paid", "cash", "2026-12-09T06:00:00Z", [{ ...a, quantity: 2 }, { ...b, quantity: 1 }]),
    o("2", 100, "new", "paid", "razorpay", "2026-12-09T07:00:00Z", [{ ...b, quantity: 1 }]),
    o("3", 900, "awaiting_cash", "pending", "cash", "2026-12-09T08:00:00Z", [{ ...a, quantity: 5 }]),   // unpaid: ignored
    o("4", 180, "cancelled", "refunded", "razorpay", "2026-12-09T09:00:00Z", [{ ...a, quantity: 1 }]), // refunded: ignored
  ];
  const stats = itemStats(orders);
  assert.deepEqual(stats.map((s) => [s.name, s.quantity, s.revenue, s.orders]), [["Biryani", 2, 360, 1], ["Dosa", 2, 200, 2]].sort((x, y) => (y[1] as number) - (x[1] as number) || (y[2] as number) - (x[2] as number)));
  assert.equal(stats.reduce((s, x) => s + x.revenue, 0), 560); // = revenue of orders 1 and 2 (460 + 100)
});

test("CSV escaping and formula-injection protection", () => {
  assert.equal(csvCell('He said "hi", ok'), '"He said ""hi"", ok"');
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell("+91 98765"), "'+91 98765");
  assert.equal(csvCell(-5), "-5"); assert.equal(csvCell(null), ""); assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
  const csv = toCsv(["A", "B"], [[1, "x,y"]]);
  assert.ok(csv.startsWith("\ufeffA,B\r\n1,\"x,y\"\r\n"));
});

test("role permission matrix", () => {
  const cashPending = { status: "awaiting_cash", payment_status: "pending", payment_method: "cash" };
  const paidNew = { status: "new", payment_status: "paid", payment_method: "razorpay" };
  const paidPrep = { status: "preparing", payment_status: "paid", payment_method: "cash" };
  const paidReady = { status: "ready", payment_status: "paid", payment_method: "cash" };
  assert.equal(canPerform("cashier", "confirm_cash_paid", cashPending).ok, true);
  assert.equal(canPerform("kitchen", "confirm_cash_paid", cashPending).code, "forbidden");
  assert.equal(canPerform("waiter", "confirm_cash_paid", cashPending).code, "forbidden");
  assert.equal(canPerform("kitchen", "preparing", paidNew).ok, true);
  assert.equal(canPerform("kitchen", "ready", paidPrep).ok, true);
  assert.equal(canPerform("kitchen", "delivered", paidReady).code, "forbidden");
  assert.equal(canPerform("waiter", "delivered", paidReady).ok, true);
  assert.equal(canPerform("waiter", "preparing", paidNew).code, "forbidden");
  assert.equal(canPerform("kitchen", "preparing", { ...paidNew, payment_status: "pending" }).code, "state"); // not paid
  assert.equal(canPerform("kitchen", "ready", paidNew).code, "state");                                   // must be preparing first
  assert.equal(canPerform("cashier", "cancelled", cashPending).ok, true);
  assert.equal(canPerform("cashier", "cancelled", paidNew).code, "forbidden");
  assert.equal(canPerform("manager", "cancelled", paidNew).ok, true);
  assert.equal(canPerform("cashier", "mark_refunded", paidNew).code, "forbidden");
  assert.equal(canPerform("owner", "mark_refunded", paidNew).ok, true);
  assert.equal(canPerform("owner", "mark_refunded", cashPending).code, "state");
  assert.equal(canPerform("hacker", "preparing", paidNew).code, "forbidden");
  assert.equal(canPerform("owner", "cancelled", { status: "delivered", payment_status: "paid" }).code, "state");
});
