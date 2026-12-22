import { NextResponse } from "next/server";
import { ALL_ROLES } from "../../../../lib/permissions";
import { errorResponse, requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Live order board for staff. Same orders the old /staff page showed (paid, or cash waiting for payment),
// but read on the server after a role check, so staff can no longer query the orders table directly.
export async function GET(req: Request) {
  try {
    const { role, db } = await requireRole(req, ALL_ROLES);
    const { data, error } = await db.from("orders")
      .select("id,table_number,status,total,payment_status,payment_method,eta_minutes,created_at,order_items(quantity,unit_price,menu_items(name))")
      .or("payment_status.eq.paid,and(payment_method.eq.cash,payment_status.eq.pending)")
      .order("created_at", { ascending: false }).limit(80);
    if (error) throw error;
    return NextResponse.json({ role, orders: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return errorResponse(e, "Could not load orders."); }
}
