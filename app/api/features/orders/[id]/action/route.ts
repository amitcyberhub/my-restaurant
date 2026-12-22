
import { NextResponse } from "next/server";
import { logActivity, requireRole } from "../../../../../../lib/server-auth";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { user, role, db } = await requireRole(req, [
      "owner", "manager", "cashier", "kitchen", "waiter"
    ]);

    const { id } = await params;
    const { action, eta_minutes } = await req.json();

    const { data: order, error: readError } = await db
      .from("orders")
      .select("id,status,payment_method,payment_status,eta_minutes,table_number,customer_mobile,customer_name,total,loyalty_points_earned")
      .eq("id", id)
      .single();

    if (readError || !order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    let patch: Record<string, any> = {};

    if (action === "confirm_cash") {
      if (!["cashier", "owner"].includes(role)) {
        return NextResponse.json({ error: "Only Cashier or Owner can confirm cash." }, { status: 403 });
      }
      if (order.payment_method !== "cash" || order.payment_status !== "pending") {
        return NextResponse.json({ error: "This cash payment is not awaiting confirmation." }, { status: 409 });
      }
      patch = { payment_status: "paid", status: "new" };

    } else if (action === "accept" || action === "preparing") {
      if (!["kitchen", "manager", "owner"].includes(role)) {
        return NextResponse.json({ error: "Kitchen access required." }, { status: 403 });
      }
      if (order.payment_status !== "paid" || order.status !== "new") {
        return NextResponse.json({ error: "Only a new paid order can start preparation." }, { status: 409 });
      }

      const eta = Math.max(
        1,
        Math.min(240, Number(eta_minutes || order.eta_minutes || 20))
      );

      // "accepted" is not a valid database status.
      // Accepting an order starts preparation directly.
      patch = {
        status: "preparing",
        eta_minutes: eta,
        estimated_ready_at: new Date(Date.now() + eta * 60000).toISOString()
      };

    } else if (action === "ready") {
      if (!["kitchen", "manager", "owner"].includes(role)) {
        return NextResponse.json({ error: "Kitchen access required." }, { status: 403 });
      }
      if (order.status !== "preparing") {
        return NextResponse.json({ error: "Only preparing orders can be marked ready." }, { status: 409 });
      }
      patch = { status: "ready" };

    } else if (action === "delivered") {
      if (!["waiter", "manager", "owner"].includes(role)) {
        return NextResponse.json({ error: "Waiter access required." }, { status: 403 });
      }
      if (order.status !== "ready") {
        return NextResponse.json({ error: "Only ready orders can be delivered." }, { status: 409 });
      }
      patch = { status: "delivered" };

    } else if (action === "cancel") {
      if (!["manager", "owner"].includes(role)) {
        return NextResponse.json({ error: "Manager access required." }, { status: 403 });
      }
      if (["delivered", "cancelled"].includes(order.status)) {
        return NextResponse.json({ error: "This order cannot be cancelled." }, { status: 409 });
      }
      patch = { status: "cancelled" };

    } else {
      return NextResponse.json({ error: "Unknown action." }, { status: 400 });
    }

    const { error } = await db.from("orders").update(patch).eq("id", id);
    if (error) throw error;

    if (action === "delivered" && order.customer_mobile && !Number(order.loyalty_points_earned || 0)) {
      const { data: settings } = await db.from("restaurant_settings")
        .select("loyalty_points_per_100").eq("id", 1).maybeSingle();

      const points = Math.floor(
        Number(order.total || 0) / 100 * Number(settings?.loyalty_points_per_100 || 1)
      );

      if (points > 0) {
        const { data: loyalty } = await db.from("customer_loyalty")
          .select("points_balance,lifetime_points")
          .eq("mobile", order.customer_mobile).maybeSingle();

        const balance = Number(loyalty?.points_balance || 0) + points;
        const lifetime = Number(loyalty?.lifetime_points || 0) + points;

        const { error: loyaltyError } = await db.from("customer_loyalty").upsert({
          mobile: order.customer_mobile,
          customer_name: order.customer_name || "Customer",
          points_balance: balance,
          lifetime_points: lifetime,
          updated_at: new Date().toISOString()
        }, { onConflict: "mobile" });

        if (!loyaltyError) {
          await db.from("loyalty_transactions").insert({
            customer_mobile: order.customer_mobile,
            order_id: id,
            points,
            transaction_type: "earned"
          });
          await db.from("orders").update({ loyalty_points_earned: points }).eq("id", id);
        }
      }
    }

    if (action === "delivered") {
      await db.from("restaurant_tables")
        .update({ occupancy_status: "occupied" })
        .eq("table_number", order.table_number);
    }

    const { error: auditError } = await db.from("restaurant_order_events").insert({
      order_id: id,
      staff_user_id: user.id,
      staff_role: role,
      action: String(action)
    });

    if (auditError) {
      console.error("Order audit event could not be stored:", auditError.message);
    }

    // A separate actor-attributed activity record powers Owner vs individual Staff reports.
    const { data: actorProfile } = await db.from("profiles")
      .select("staff_code,full_name").eq("id", user.id).maybeSingle();
    await logActivity(db, {
      user_id: user.id,
      actor_role: role,
      actor_staff_code: actorProfile?.staff_code ?? null,
      actor_name: actorProfile?.full_name ?? null,
      action: `order_${String(action)}`,
      order_id: id,
      details: { role, previous_status: order.status, new_status: patch.status ?? order.status, payment_status: patch.payment_status ?? order.payment_status }
    });

    return NextResponse.json({ ok: true, updated_by: user.id });

  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Action failed." }, { status: 401 });
  }
}
