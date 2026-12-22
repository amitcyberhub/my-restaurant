import { NextResponse } from "next/server";
import { ALL_ROLES } from "../../../../lib/permissions";
import { errorResponse, HttpError, requireRole } from "../../../../lib/server-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function getRange(period: string, value: string | null) {
  const now = new Date();
  if (period === "daily") {
    const day = value || new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, "Date must use YYYY-MM-DD format.");
    const start = new Date(`${day}T00:00:00+05:30`);
    return { label: day, start: start.toISOString(), end: new Date(start.getTime() + 86400000).toISOString() };
  }
  if (period === "monthly") {
    const month = value || new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now);
    if (!/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, "Month must use YYYY-MM format.");
    const [year, mon] = month.split("-").map(Number);
    const start = new Date(`${month}-01T00:00:00+05:30`);
    const end = new Date(Date.UTC(year, mon, 1) - 330 * 60000);
    return { label: month, start: start.toISOString(), end: end.toISOString() };
  }
  throw new HttpError(400, "Period must be daily or monthly.");
}

export async function GET(req: Request) {
  try {
    const { user, role, profile, db } = await requireRole(req, ALL_ROLES);
    const url = new URL(req.url);
    const period = url.searchParams.get("period") || "daily";
    const range = getRange(period, url.searchParams.get("value"));
    const { data, error } = await db.from("staff_activity")
      .select("id,action,order_id,details,created_at")
      .eq("user_id", user.id)
      .gte("created_at", range.start)
      .lt("created_at", range.end)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    const activities = data || [];
    return NextResponse.json({
      staff: { id: user.id, name: profile.full_name, staff_code: profile.staff_code, role },
      period, label: range.label,
      total_actions: activities.length,
      order_actions: activities.filter((x: any) => Boolean(x.order_id)).length,
      activities
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error, "Could not load your work report.");
  }
}
