import { NextResponse } from "next/server";
import { canPerform, ORDER_ACTIONS, type OrderAction } from "../../../../../lib/permissions";
import { errorResponse, HttpError, logActivity, requireRole } from "../../../../../lib/server-auth";

export const runtime = "nodejs";

// PATCH { status: "confirm_cash_paid" | "preparing" | "ready" | "delivered" | "cancelled" | "mark_refunded" }
// The role comes from the database. canPerform() decides what each role may do.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, role, db } = await requireRole(req, ["owner", "manager", "waiter", "kitchen", "cashier"]);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const action = body?.status as OrderAction;
    if (!ORDER_ACTIONS.includes(action)) throw new HttpError(400, "Invalid status.");

    const { data: order, error: oe } = await db.from("orders").select("status,payment_status,payment_method,eta_minutes").eq("id", id).maybeSingle();
    if (oe) throw oe;
    if (!order) throw new HttpError(404, "Order not found.");

    const check = canPerform(role, action, order);
    if (!check.ok) throw new HttpError(check.code === "forbidden" ? 403 : 409, check.reason || "Not allowed.");

    let patch: Record<string, unknown>;
    switch (action) {
      case "confirm_cash_paid": patch = { payment_status: "paid", status: "new" }; break;
      case "preparing": {
        const eta = Math.max(1, Math.min(240, Number(order.eta_minutes || 20)));
        patch = { status: "preparing", estimated_ready_at: new Date(Date.now() + eta * 60000).toISOString() };
        break;
      }
      case "mark_refunded": patch = { payment_status: "refunded", status: "cancelled" }; break;
      default: patch = { status: action };
    }

    // Compare-and-set: only update if nobody changed the order since we read it (two staff tapping at once).
    const { data: updated, error: ue } = await db.from("orders").update(patch).eq("id", id).eq("status", order.status).eq("payment_status", order.payment_status).select("id");
    if (ue) throw ue;
    if (!updated?.length) throw new HttpError(409, "This order was just updated by someone else. Refresh and try again.");

    await logActivity(db, { user_id: user.id, action: `order_${action}`, order_id: id, details: { from_status: order.status, from_payment: order.payment_status } });
    return NextResponse.json({ ok: true });
  } catch (e) { return errorResponse(e, "Update failed."); }
}
