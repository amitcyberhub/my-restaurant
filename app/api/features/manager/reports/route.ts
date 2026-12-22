import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner", "manager"]);

    const url = new URL(req.url);
    const days = Math.min(
      365,
      Math.max(1, Number(url.searchParams.get("days") || 30))
    );

    const since = new Date(
      Date.now() - days * 86400000
    ).toISOString();

    const [
      { data: orders, error: oe },
      { data: reviews, error: re },
      { data: profiles, error: pe },
      { data: activities, error: ae },
    ] = await Promise.all([
      db.from("orders")
        .select("id,status,total,payment_status,payment_method,created_at")
        .gte("created_at", since),

      db.from("restaurant_reviews")
        .select("id,order_id,customer_name,food_quality,food_taste,service_rating,value_rating,comment,created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false }),

      db.from("profiles")
        .select("id,full_name,staff_code,role,is_active")
        .neq("role", "owner"),

      db.from("staff_activity")
        .select("id,user_id,actor_role,actor_staff_code,actor_name,action,order_id,details,created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(5000),
    ]);

    if (oe) throw oe;
    if (re) throw re;
    if (pe) throw pe;
    if (ae) throw ae;

    // Sales calculations
    const paidIds = (orders || [])
      .filter(
        (o: any) =>
          o.payment_status === "paid" &&
          o.status !== "cancelled"
      )
      .map((o: any) => o.id);

    let bestSellers: any[] = [];

    if (paidIds.length) {
      const { data: itemRows, error: ie } = await db
        .from("order_items")
        .select("menu_item_id,quantity,unit_price,menu_items(name)")
        .in("order_id", paidIds);

      if (ie) throw ie;

      const agg = new Map<
        string,
        { name: string; quantity: number; revenue: number }
      >();

      for (const row of itemRows || []) {
        const key = String(row.menu_item_id);

        const old = agg.get(key) || {
          name: row.menu_items?.[0]?.name || "Menu item",
          quantity: 0,
          revenue: 0,
        };

        old.quantity += Number(row.quantity || 0);
        old.revenue +=
          Number(row.quantity || 0) * Number(row.unit_price || 0);

        agg.set(key, old);
      }

      bestSellers = [...agg.values()]
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 10);
    }

    const paid = (orders || []).filter(
      (o: any) => o.payment_status === "paid"
    );

    const avg = (key: string) => {
      const values = (reviews || []).map((r: any) =>
        Number(r[key])
      );

      return values.length
        ? Number(
            (
              values.reduce((a, b) => a + b, 0) /
              values.length
            ).toFixed(2)
          )
        : 0;
    };

    // Individual staff activity reporting
    const profileMap = new Map<string, any>();
    const staffMap = new Map<string, any>();
for (const profile of profiles || []) {
  profileMap.set(profile.id, profile);

  if (profile.role === "owner") continue;

      staffMap.set(profile.id, {
        id: profile.id,
        name: profile.full_name || "Staff",
        staff_code: profile.staff_code || "Not assigned",
        role: profile.role || "unknown",
        is_active: profile.is_active,
        total_actions: 0,
        order_actions: 0,
        action_counts: {},
        activities: [],
      });
    }

    for (const activity of activities || []) {
      const staffId = activity.user_id;

      if (!staffId) continue;

      const profile = profileMap.get(staffId);

      // Owner actions must never be counted as staff work.
      const actorRole =
        activity.actor_role || profile?.role || "unknown";

      if (actorRole === "owner" || profile?.role === "owner") {
        continue;
      }

      if (!staffMap.has(staffId)) {
        staffMap.set(staffId, {
          id: staffId,
          name: activity.actor_name || "Staff",
          staff_code:
            activity.actor_staff_code || "Not assigned",
          role: actorRole,
          is_active: null,
          total_actions: 0,
          order_actions: 0,
          action_counts: {},
          activities: [],
        });
      }

      const staff = staffMap.get(staffId);
      const action = activity.action || "unknown";

      staff.total_actions += 1;

      if (activity.order_id) {
        staff.order_actions += 1;
      }

      staff.action_counts[action] =
        (staff.action_counts[action] || 0) + 1;

      staff.activities.push({
        id: activity.id,
        action,
        order_id: activity.order_id,
        details: activity.details,
        created_at: activity.created_at,
      });
    }

    const individualStaffReports = [...staffMap.values()]
      .map((staff) => ({
        ...staff,
        activities: staff.activities.slice(0, 100),
      }))
      .sort(
        (a, b) => b.total_actions - a.total_actions
      );

    return NextResponse.json(
      {
        days,
        reviews: reviews || [],
        best_sellers: bestSellers,
        orders: orders?.length || 0,
        paid_orders: paid.length,
        revenue: paid.reduce(
          (sum: number, o: any) => sum + Number(o.total || 0),
          0
        ),
        cash: paid
          .filter((o: any) => o.payment_method === "cash")
          .reduce(
            (sum: number, o: any) => sum + Number(o.total || 0),
            0
          ),
        online: paid
          .filter((o: any) => o.payment_method !== "cash")
          .reduce(
            (sum: number, o: any) => sum + Number(o.total || 0),
            0
          ),
        pending: (orders || []).filter(
          (o: any) => o.payment_status === "pending"
        ).length,
        delivered: (orders || []).filter(
          (o: any) => o.status === "delivered"
        ).length,
        ratings: {
          food_quality: avg("food_quality"),
          food_taste: avg("food_taste"),
          service: avg("service_rating"),
          value: avg("value_rating"),
        },
        staff_activity: individualStaffReports,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Report access denied." },
      { status: 401 }
    );
  }
}