import { NextResponse } from "next/server";
import { addDays, addMonths, dateKey, daysInMonth, labelMonth, monthKeyOf, startOfDay, startOfMonth, TZ } from "../../../../lib/dates";
import { bucketByDay, bucketByMonth, itemStats, percentChange, summarize } from "../../../../lib/analytics";
import { fetchOrdersDetailed, fetchOrdersLight } from "../../../../lib/queries";
import { errorResponse, requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner only. Everything on the Overview screen, calculated from the real orders table.
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const now = new Date();
    const today = dateKey(now), month = monthKeyOf(now), prevMonth = addMonths(month, -1), firstMonth = addMonths(month, -11);
    const endIso = startOfDay(addDays(today, 1)).toISOString();

    const light = await fetchOrdersLight(db, startOfMonth(firstMonth).toISOString(), endIso);
    const withKeys = light.map((o) => { const d = new Date(o.created_at); return { o, day: dateKey(d), month: monthKeyOf(d) }; });

    const todayOrders = withKeys.filter((x) => x.day === today).map((x) => x.o);
    const monthOrders = withKeys.filter((x) => x.month === month).map((x) => x.o);
    const prevOrders = withKeys.filter((x) => x.month === prevMonth).map((x) => x.o);
    const dom = Number(today.slice(8, 10));
    const prevSamePeriod = withKeys.filter((x) => x.month === prevMonth && Number(x.day.slice(8, 10)) <= Math.min(dom, daysInMonth(prevMonth))).map((x) => x.o);

    const sToday = summarize(todayOrders), sMonth = summarize(monthOrders), sPrev = summarize(prevOrders), sPrevSame = summarize(prevSamePeriod);

    const detailed = await fetchOrdersDetailed(db, startOfMonth(month).toISOString(), endIso, (q) => q.eq("payment_status", "paid").neq("status", "cancelled"));
    const topItems = itemStats(detailed).slice(0, 10);

    return NextResponse.json({
      meta: { tz: TZ, today, month, monthLabel: labelMonth(month), prevMonthLabel: labelMonth(prevMonth), generatedAt: now.toISOString() },
      today: sToday, month: sMonth, prevMonth: sPrev, prevMonthSamePeriod: sPrevSame,
      comparison: {
        revenuePct: percentChange(sMonth.revenue, sPrev.revenue),
        ordersPct: percentChange(sMonth.totalOrders, sPrev.totalOrders),
        aovPct: percentChange(sMonth.averageOrderValue, sPrev.averageOrderValue),
        revenuePctSamePeriod: percentChange(sMonth.revenue, sPrevSame.revenue),
        ordersPctSamePeriod: percentChange(sMonth.totalOrders, sPrevSame.totalOrders),
      },
      daily: bucketByDay(light, addDays(today, -29), today),
      monthly: bucketByMonth(light, firstMonth, month),
      topItems,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return errorResponse(e, "Could not calculate analytics."); }
}
