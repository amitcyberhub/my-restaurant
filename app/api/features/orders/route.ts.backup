import { NextResponse } from "next/server";
import { requireRole } from "../../../../lib/server-auth";

export async function GET(req: Request) {
  try {
    const { db, role } = await requireRole(req, ["owner", "manager", "cashier", "kitchen", "waiter"]);
    const { data, error } = await db.from("orders")
      .select("id,table_number,status,total,payment_status,payment_method,eta_minutes,estimated_ready_at,customer_name,customer_mobile,special_instructions,created_at,order_items(quantity,unit_price,menu_items(name))")
      .order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    const filtered = (data || []).filter((o: any) => {
      if (role === "owner" || role === "manager") return true;
      if (role === "cashier") return o.payment_method === "cash";
      if (role === "kitchen") return o.payment_status === "paid" && ["new", "accepted", "preparing"].includes(o.status);
      return o.status === "ready";
    });
    return NextResponse.json({ orders: filtered });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Orders unavailable." }, { status: 401 });
  }
}
