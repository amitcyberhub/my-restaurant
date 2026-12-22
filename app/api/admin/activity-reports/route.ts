import { NextResponse } from "next/server";
import { errorResponse, HttpError, requireRole } from "../../../../lib/server-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function dayRange(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError(400, "Date must use YYYY-MM-DD format.");
  // Restaurant reporting day uses India Standard Time (UTC+05:30).
  const start = new Date(`${day}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const url = new URL(req.url);
    const day = url.searchParams.get("date") || new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
    const { start, end } = dayRange(day);

    const [{ data: profiles, error: pe }, { data: logs, error: le }, { data: events, error: ee }] = await Promise.all([
      db.from("profiles").select("id,staff_code,full_name,email,role,is_active").order("created_at", { ascending: true }),
      db.from("staff_activity").select("id,user_id,target_user_id,actor_role,actor_staff_code,actor_name,action,order_id,details,created_at").gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).limit(2000),
      db.from("restaurant_order_events").select("id,staff_user_id,staff_role,action,order_id,created_at").gte("created_at", start).lt("created_at", end).order("created_at", { ascending: false }).limit(2000)
    ]);
    if (pe) throw pe;
    if (le) throw le;
    // Older installations may not have the optional order-event table; staff_activity remains the source of truth.
    if (ee && !String(ee.message || "").toLowerCase().includes("does not exist")) throw ee;

    const byId = new Map((profiles || []).map((p: any) => [p.id, p]));
    const normalized = (logs || []).map((a: any) => {
      const actor: any = byId.get(a.user_id);
      const role = a.actor_role || actor?.role || "unknown";
      return {
        id: a.id, actor_id: a.user_id, actor_role: role,
        actor_name: a.actor_name || actor?.full_name || "Unknown user",
        staff_code: a.actor_staff_code || actor?.staff_code || "—",
        action: a.action, order_id: a.order_id, details: a.details || {}, created_at: a.created_at,
        target_user_id: a.target_user_id
      };
    });
    const seen = new Set(normalized.map((a: any) => `${a.actor_id}:${a.order_id}:${a.action}:${a.created_at}`));
    for (const e of events || []) {
      const actor: any = byId.get(e.staff_user_id);
      const key = `${e.staff_user_id}:${e.order_id}:order_${e.action}:${e.created_at}`;
      if (seen.has(key)) continue;
      normalized.push({ id: `event-${e.id}`, actor_id: e.staff_user_id, actor_role: e.staff_role || actor?.role || "unknown", actor_name: actor?.full_name || "Unknown user", staff_code: actor?.staff_code || "—", action: `order_${e.action}`, order_id: e.order_id, details: {}, created_at: e.created_at, target_user_id: null });
    }
    normalized.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const owners = normalized.filter((a: any) => a.actor_role === "owner");
    const staffActivities = normalized.filter((a: any) => a.actor_role !== "owner");
    const staff = (profiles || []).filter((p: any) => p.role !== "owner").map((p: any) => {
      const items = staffActivities.filter((a: any) => a.actor_id === p.id);
      return { ...p, activity_count: items.length, activities: items };
    });
    return NextResponse.json({ date: day, owner_activities: owners, staff, staff_activities: staffActivities, totals: { owner: owners.length, staff: staffActivities.length, staff_members: staff.length } }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return errorResponse(e, "Could not load activity reports."); }
}
