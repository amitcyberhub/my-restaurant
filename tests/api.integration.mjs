// End-to-end API test: starts a mock Supabase + the real built Next.js server (npm run build first).
// Run:  npm run test:api
import { spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { createMock } from "./mock-supabase.mjs";

const MOCK = 4010, APP = 3100, BASE = `http://127.0.0.1:${APP}`;
const WEBHOOK_SECRET = "whsec_test";
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const U = { owner: id(1), manager: id(2), waiter: id(3), kitchen: id(4), cashier: id(5), inactive: id(6), noprofile: id(7) };
const prof = (k, role, active = true) => ({ id: U[k], role, is_active: active, full_name: k[0].toUpperCase() + k.slice(1) + " Test", staff_code: "MR-000" + Object.keys(U).indexOf(k), email: `${k}@x.com`, phone: null, created_at: "2026-01-01T00:00:00Z" });

const now = Date.now(), min = 60000;
const iso = (t) => new Date(t).toISOString();
const IST = 330 * min;
const nowIst = new Date(now + IST);
const prevMonthDay = (d) => iso(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth() - 1, d, 6, 30)); // noon IST
const mi = { biryani: ["m1", "Veg Biryani", "Mains"], dosa: ["m2", "Masala Dosa", "Starters"], soda: ["m3", "Fresh Lime Soda", "Beverages"], paneer: ["m4", "Paneer Butter Masala", "Mains"] };
const line = (k, qty, price) => ({ menu_item_id: mi[k][0], quantity: qty, unit_price: price, menu_items: { name: mi[k][1], category: mi[k][2] } });
const ord = (n, o) => ({ id: `${String(n).repeat(8)}-0000-4000-8000-000000000000`, short_id: String(n).repeat(8), table_number: 1, eta_minutes: 20, customer_name: "Guest", customer_mobile: "9000000000", razorpay_order_id: null, razorpay_payment_id: null, order_items: [], ...o });
const orders = [
  ord(1, { created_at: iso(now - 5 * min), status: "delivered", payment_status: "paid", payment_method: "cash", total: 440, customer_name: "Ravi", customer_mobile: "9876543210", order_items: [line("biryani", 2, 180), line("soda", 1, 80)] }),
  ord(2, { created_at: iso(now - 4 * min), status: "new", payment_status: "paid", payment_method: "razorpay", total: 100, customer_name: "=SUM(1+1)", customer_mobile: "9123456780", order_items: [line("dosa", 1, 100)] }),
  ord(3, { created_at: iso(now - 3 * min), status: "awaiting_cash", payment_status: "pending", payment_method: "cash", total: 220, order_items: [line("paneer", 1, 220)] }),
  ord(4, { created_at: iso(now - 2 * min), status: "pending_payment", payment_status: "pending", payment_method: "razorpay", razorpay_order_id: "order_TEST4", total: 180, order_items: [line("biryani", 1, 180)] }),
  ord(5, { created_at: iso(now - 2 * min), status: "cancelled", payment_status: "pending", payment_method: "cash", total: 80, order_items: [line("soda", 1, 80)] }),
  ord(6, { created_at: iso(now - 2 * min), status: "cancelled", payment_status: "refunded", payment_method: "razorpay", total: 300, order_items: [line("paneer", 1, 220), line("soda", 1, 80)] }),
  ord(7, { created_at: iso(now - 1 * min), status: "cancelled", payment_status: "paid", payment_method: "cash", total: 120, order_items: [line("dosa", 1, 100)] }),
  ord(8, { created_at: prevMonthDay(10), status: "delivered", payment_status: "paid", payment_method: "cash", total: 500, order_items: [line("biryani", 1, 180)] }),
  ord(9, { created_at: prevMonthDay(20), status: "delivered", payment_status: "paid", payment_method: "razorpay", total: 300, order_items: [line("dosa", 3, 100)] }),
];
const mock = createMock({
  tables: { profiles: [prof("owner", "owner"), prof("manager", "manager"), prof("waiter", "waiter"), prof("kitchen", "kitchen"), prof("cashier", "cashier"), prof("inactive", "waiter", false)], orders, staff_activity: [], customers: [] },
  users: Object.fromEntries(Object.entries(U).map(([k, v]) => [v, { id: v, email: `${k}@x.com`, last_sign_in_at: "2026-12-01T10:00:00Z" }])),
  tokens: Object.fromEntries(Object.keys(U).map((k) => [`tok-${k}`, U[k]])),
});

let pass = 0, fail = 0;
const ok = (cond, name, extra = "") => { cond ? pass++ : fail++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  <-- " + extra}`); };
const call = async (path, { token, method, json, headers } = {}) => {
  const r = await fetch(BASE + path, { method: method || (json ? "POST" : "GET"), headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { "Content-Type": "application/json" } : {}), ...headers }, body: json ? JSON.stringify(json) : undefined });
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch {}
  return { status: r.status, json: j, text, headers: r.headers };
};

await new Promise((r) => mock.server.listen(MOCK, r));
const app = spawn("npx", ["next", "start", "-p", String(APP)], { env: { ...process.env, HOME: "/tmp", NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service", RAZORPAY_WEBHOOK_SECRET: WEBHOOK_SECRET, NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "secret" }, stdio: "ignore" });
for (let i = 0; i < 60; i++) { try { await fetch(BASE + "/"); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }

try {
  // ---- 1. Authentication & role gates on every owner route
  const ownerRoutes = ["/api/admin/analytics", "/api/admin/orders", "/api/admin/staff", "/api/admin/reports?type=daily&format=json"];
  for (const p of ownerRoutes) {
    ok((await call(p)).status === 401, `no token -> 401  ${p}`);
    ok((await call(p, { token: "tok-bogus" })).status === 401, `bad token -> 401  ${p}`);
    for (const r of ["manager", "waiter", "kitchen", "cashier"]) { const x = await call(p, { token: `tok-${r}` }); ok(x.status === 403, `${r} -> 403  ${p}`, x.status); }
    ok((await call(p, { token: "tok-inactive" })).status === 403, `inactive staff -> 403  ${p}`);
    ok((await call(p, { token: "tok-noprofile" })).status === 403, `login without profile -> 403  ${p}`);
    ok((await call(p, { token: "tok-owner" })).status === 200, `owner -> 200  ${p}`);
  }
  ok((await call("/api/tables", { token: "tok-manager", json: { table_number: 3 } })).status === 403, "manager cannot create table QR");
  ok((await call("/api/admin/staff-role", { token: "tok-manager", json: { email: "a@b.com", role: "waiter" } })).status === 403, "manager cannot use legacy staff-role route");

  // ---- 2. Portal separation at login
  ok((await call("/api/auth/session", { token: "tok-owner", json: { portal: "owner" } })).status === 200, "owner can enter owner portal");
  ok((await call("/api/auth/session", { token: "tok-waiter", json: { portal: "owner" } })).status === 403, "waiter rejected by owner portal");
  ok((await call("/api/auth/session", { token: "tok-owner", json: { portal: "staff" } })).status === 403, "owner told to use owner portal from staff login");
  for (const r of ["manager", "waiter", "kitchen", "cashier"]) ok((await call("/api/auth/session", { token: `tok-${r}`, json: { portal: "staff" } })).status === 200, `${r} can enter staff portal`);
  ok((await call("/api/auth/session", { token: "tok-inactive", json: { portal: "staff" } })).status === 403, "inactive staff cannot sign in");
  ok(mock.db.staff_activity.some((a) => a.action === "login"), "login recorded in activity log");

  // ---- 3. Analytics uses real rows and the paid/pending/cancelled/refunded rules
  const a = (await call("/api/admin/analytics", { token: "tok-owner" })).json;
  ok(a.today.totalOrders === 7, "today: total orders = 7", a.today.totalOrders);
  ok(a.today.paidOrders === 2 && a.today.revenue === 540, "today: paid 2, sales 540 (cancelled/refunded/pending excluded)", JSON.stringify([a.today.paidOrders, a.today.revenue]));
  ok(a.today.pendingOrders === 2 && a.today.pendingAmount === 400, "today: pending payments 2 = 400", JSON.stringify([a.today.pendingOrders, a.today.pendingAmount]));
  ok(a.today.cancelledOrders === 2 && a.today.refundedOrders === 1 && a.today.refundedAmount === 300, "today: cancelled 2, refunded 1 (300)");
  ok(a.today.paidOrders + a.today.pendingOrders + a.today.cancelledOrders + a.today.refundedOrders === a.today.totalOrders, "today: classes add up to total");
  ok(a.today.paidButCancelled === 1, "paid-but-cancelled order flagged for refund");
  ok(a.today.cashRevenue === 440 && a.today.onlineRevenue === 100, "cash/online split");
  ok(a.month.revenue === 540, "month revenue = 540", a.month.revenue);
  ok(a.prevMonth.revenue === 800 && a.prevMonth.paidOrders === 2, "previous month revenue 800 from 2 paid orders", JSON.stringify(a.prevMonth));
  ok(a.comparison.revenuePct === -32.5, "month vs previous month = -32.5%", a.comparison.revenuePct);
  ok(a.daily.length === 30 && a.daily.at(-1).revenue === 540, "30-day chart ends with today's 540");
  ok(a.monthly.length === 12 && a.monthly.at(-1).revenue === 540 && a.monthly.at(-2).revenue === 800, "12-month chart values");
  ok(a.topItems[0].name === "Veg Biryani" && a.topItems[0].quantity === 2 && a.topItems[0].revenue === 360, "most sold item = Veg Biryani x2 / 360");
  ok(JSON.stringify(a.topItems.map((x) => x.name)) === JSON.stringify(["Veg Biryani", "Masala Dosa", "Fresh Lime Soda"]), "top items order", JSON.stringify(a.topItems.map((x) => x.name)));

  // ---- 4. Orders screen
  let o = (await call("/api/admin/orders", { token: "tok-owner" })).json;
  ok(o.total === 9 && o.orders.length === 9, "orders: 9 total", o.total);
  ok(o.orders[0].items.length >= 1 && o.orders[0].customer_name !== undefined, "orders include items + customer");
  o = (await call("/api/admin/orders?q=%231111", { token: "tok-owner" })).json; // "#1111"
  ok(o.orders.length === 1 && o.orders[0].short_id === "11111111", "search by order number (#1111)", o.orders.length);
  o = (await call("/api/admin/orders?q=11111111-0000-4000-8000-000000000000", { token: "tok-owner" })).json;
  ok(o.orders.length === 1, "search by full order ID");
  o = (await call("/api/admin/orders?payment=refunded", { token: "tok-owner" })).json;
  ok(o.orders.length === 1 && o.orders[0].payment_status === "refunded", "filter payment=refunded");
  const ds = a.meta.today;
  o = (await call(`/api/admin/orders?from=${ds}&to=${ds}`, { token: "tok-owner" })).json;
  ok(o.orders.length === 7, "filter by date (today) -> 7", o.orders.length);
  ok((await call("/api/admin/orders?payment=bogus", { token: "tok-owner" })).status === 400, "invalid filter rejected");
  ok((await call("/api/admin/orders?q=a),(b", { token: "tok-owner" })).status === 200, "filter-injection characters are neutralised");

  // ---- 5. Reports + CSV
  let r = await call("/api/admin/reports?type=daily&format=csv&from=" + ds + "&to=" + ds, { token: "tok-owner" });
  ok(r.status === 200 && r.headers.get("content-type").startsWith("text/csv") && /attachment; filename=".+\.csv"/.test(r.headers.get("content-disposition")), "daily CSV headers");
  const dl = r.text.replace(/^\ufeff/, "").trim().split("\r\n");
  ok(dl.length === 2 && dl[1].startsWith(ds + ",7,2,2,2,1,540.00,"), "daily CSV row matches dashboard", dl[1]);
  r = await call("/api/admin/reports?type=monthly&format=csv", { token: "tok-owner" });
  const ml = r.text.replace(/^\ufeff/, "").trim().split("\r\n");
  ok(ml.length === 13 && ml.at(-1).includes(",540.00,") && ml.at(-2).includes(",800.00,"), "monthly CSV: 12 months, correct revenue", ml.slice(-2).join(" | "));
  r = await call("/api/admin/reports?type=items&format=csv", { token: "tok-owner" });
  const il = r.text.replace(/^\ufeff/, "").trim().split("\r\n");
  ok(il[1].startsWith("Veg Biryani,Mains,3,540.00") || il[1].startsWith("Masala Dosa") || il[1].startsWith("Veg Biryani"), "item-wise CSV has real items", il[1]);
  r = await call("/api/admin/reports?type=orders&format=csv", { token: "tok-owner" });
  const ol = r.text.replace(/^\ufeff/, "").trim().split("\r\n");
  ok(ol.length === 10, "order-history CSV: header + 9 orders", ol.length);
  ok(r.text.includes("'=SUM(1+1)") && !/,=SUM/.test(r.text), "CSV formula injection neutralised");
  ok(ol[0].includes("Payment Method") && ol[0].includes("Payment Status"), "order-history CSV has payment columns");
  ok((await call("/api/admin/reports?type=orders&format=csv", { token: "tok-waiter" })).status === 403, "staff cannot download CSV");
  ok((await call("/api/admin/reports?type=daily&from=2026-13-40&to=2026-01-01", { token: "tok-owner" })).status === 400, "bad dates rejected");

  // ---- 6. Staff management
  const create = (token, body) => call("/api/admin/staff", { token, json: body });
  const good = { full_name: "Asha Verma", email: "Asha@Example.com", phone: "9876543210", role: "cashier", password: "Strong123" };
  ok((await create("tok-manager", good)).status === 403, "manager cannot create staff");
  ok((await create("tok-owner", { ...good, password: "short1" })).status === 400, "weak password rejected");
  ok((await create("tok-owner", { ...good, password: "onlyletters" })).status === 400, "password without number rejected");
  ok((await create("tok-owner", { ...good, role: "owner" })).status === 400, "cannot create another owner via API");
  ok((await create("tok-owner", { ...good, role: "god" })).status === 400, "unknown role rejected");
  ok((await create("tok-owner", { ...good, email: "nope" })).status === 400, "bad email rejected");
  const c = await create("tok-owner", good);
  ok(c.status === 201 && c.json.staff.role === "cashier" && c.json.staff.is_active === true && c.json.staff.email === "asha@example.com", "owner creates cashier (email lower-cased)", c.text);
  ok(!c.text.includes("Strong123"), "password never returned by API");
  ok(!JSON.stringify(mock.db).includes("Strong123"), "password never stored in database tables");
  ok((await create("tok-owner", good)).status === 409, "duplicate email -> 409");
  const newId = c.json.staff.id;
  const list = (await call("/api/admin/staff", { token: "tok-owner" })).json.staff;
  ok(list.some((s) => s.id === newId) && list.every((s) => !("password" in s)), "staff list shows new member");
  let p = await call(`/api/admin/staff/${newId}`, { token: "tok-owner", method: "PATCH", json: { role: "kitchen" } });
  ok(p.status === 200 && mock.db.profiles.find((x) => x.id === newId).role === "kitchen", "owner changes role");
  p = await call(`/api/admin/staff/${newId}`, { token: "tok-owner", method: "PATCH", json: { is_active: false } });
  ok(p.status === 200 && mock.db.profiles.find((x) => x.id === newId).is_active === false && mock.calls.some((x) => x.op === "updateUser" && x.id === newId && x.ban === "876000h"), "deactivate = profile off + auth login banned");
  p = await call(`/api/admin/staff/${newId}`, { token: "tok-owner", method: "PATCH", json: { is_active: true } });
  ok(p.status === 200 && mock.calls.some((x) => x.id === newId && x.ban === "none"), "reactivate lifts the ban");
  ok((await call(`/api/admin/staff/${U.owner}`, { token: "tok-owner", method: "PATCH", json: { is_active: false } })).status === 403, "owner account cannot be edited via staff API");
  ok((await call(`/api/admin/staff/${newId}`, { token: "tok-waiter", method: "PATCH", json: { role: "owner" } })).status === 403, "waiter cannot change roles");
  ok((await call(`/api/admin/staff/not-a-uuid`, { token: "tok-owner", method: "PATCH", json: { role: "waiter" } })).status === 400, "invalid id rejected");
  const rp = (token, pw) => call(`/api/admin/staff/${newId}/reset-password`, { token, json: { password: pw } });
  ok((await rp("tok-cashier", "Newpass123")).status === 403, "staff cannot reset passwords");
  ok((await rp("tok-owner", "weak")).status === 400, "reset: weak password rejected");
  const rr = await rp("tok-owner", "Newpass123");
  ok(rr.status === 200 && mock.calls.some((x) => x.id === newId && x.passwordSet) && !rr.text.includes("Newpass123"), "owner resets staff password (not echoed)");
  ok((await call(`/api/admin/staff/${U.owner}/reset-password`, { token: "tok-owner", json: { password: "Newpass123" } })).status === 403, "cannot reset an owner's password here");
  const det = (await call(`/api/admin/staff/${newId}`, { token: "tok-owner" })).json;
  ok(det.activity.some((x) => x.action === "staff_created") && det.activity.some((x) => x.action === "password_reset"), "staff detail shows activity");

  // ---- 7. Staff board + order actions by role
  const board = await call("/api/staff/orders", { token: "tok-waiter" });
  ok(board.status === 200 && board.json.orders.length > 0 && !board.text.includes("customer_mobile"), "staff board works and hides customer mobile");
  ok((await call("/api/staff/orders")).status === 401, "staff board needs login");
  const st = (token, oid, status) => call(`/api/orders/${oid}/status`, { token, method: "PATCH", json: { status } });
  const live = (n) => mock.db.orders.find((x) => x.id === orders[n].id);
  const o3 = orders[2].id, o2 = orders[1].id, o1 = orders[0].id, o7 = orders[6].id;
  ok((await st("tok-kitchen", o3, "confirm_cash_paid")).status === 403, "kitchen cannot confirm cash");
  ok((await st("tok-waiter", o3, "confirm_cash_paid")).status === 403, "waiter cannot confirm cash");
  ok((await st("tok-cashier", o3, "confirm_cash_paid")).status === 200 && live(2).payment_status === "paid" && live(2).status === "new", "cashier confirms cash");
  ok((await st("tok-cashier", o3, "confirm_cash_paid")).status === 409, "cash cannot be confirmed twice");
  ok((await st("tok-cashier", o3, "preparing")).status === 403, "cashier cannot start kitchen");
  ok((await st("tok-kitchen", o3, "ready")).status === 409, "cannot skip 'preparing'");
  ok((await st("tok-kitchen", o3, "preparing")).status === 200 && live(2).estimated_ready_at, "kitchen starts preparing (ETA set)");
  ok((await st("tok-kitchen", o3, "ready")).status === 200, "kitchen marks ready");
  ok((await st("tok-kitchen", o3, "delivered")).status === 403, "kitchen cannot deliver");
  ok((await st("tok-waiter", o3, "delivered")).status === 200, "waiter delivers");
  ok((await st("tok-cashier", o2, "cancelled")).status === 403, "cashier cannot cancel a PAID order");
  ok((await st("tok-manager", o2, "cancelled")).status === 200, "manager cancels paid order");
  ok((await st("tok-cashier", o2, "mark_refunded")).status === 403, "cashier cannot mark refunded");
  ok((await st("tok-owner", o7, "mark_refunded")).status === 200 && live(6).payment_status === "refunded", "owner marks refund");
  ok((await st("tok-owner", orders[4].id, "mark_refunded")).status === 409, "cannot refund an unpaid order");
  ok((await st("tok-owner", o1, "bogus")).status === 400, "unknown action rejected");
  ok((await st("tok-bogus", o1, "ready")).status === 401, "status route needs real login");
  ok((await st("tok-cashier", orders[3].id, "cancelled")).status === 200, "cashier cancels an unpaid order");
  ok(mock.db.staff_activity.filter((x) => x.action.startsWith("order_") && x.user_id).length === 7, "all 7 successful order actions logged with who did them");

  // ---- 8. Razorpay webhook + public flows still work
  const body = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_TEST", order_id: "order_TEST4" } } } });
  ok((await call("/api/payments/webhook", { method: "POST", headers: { "Content-Type": "application/json", "x-razorpay-signature": "00" }, json: undefined })).status !== 200, "webhook without valid signature is refused");
  const bad = await fetch(BASE + "/api/payments/webhook", { method: "POST", headers: { "x-razorpay-signature": "deadbeef" }, body });
  ok(bad.status === 400, "webhook with wrong signature -> 400");
  live(3).status = "pending_payment"; live(3).payment_status = "pending";
  const good2 = await fetch(BASE + "/api/payments/webhook", { method: "POST", headers: { "x-razorpay-signature": createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex") }, body });
  ok(good2.status === 200 && live(3).payment_status === "paid" && live(3).razorpay_payment_id === "pay_TEST", "valid Razorpay webhook marks order paid");
  const tr = await call(`/api/orders/${orders[0].id}`);
  ok(tr.status === 200 && tr.json.items.length === 2, "customer order tracking API still public and working");
  for (const page of ["/", "/menu", "/login", "/admin-login", "/forgot-password", "/reset-password", "/staff", "/admin"]) ok((await fetch(BASE + page)).status === 200, `page renders  ${page}`);
  const h = (await fetch(BASE + "/admin-login")).headers;
  ok(h.get("x-frame-options") === "DENY" && h.get("x-content-type-options") === "nosniff", "security headers present");
} finally {
  app.kill("SIGTERM"); mock.server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
