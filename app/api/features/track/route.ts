import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/server-auth";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const { name, mobile, kind } = await req.json();
    const cleanName = String(name || "").trim();
    const cleanMobile = String(mobile || "").replace(/\D/g, "");
    if (cleanName.length < 2 || !/^[6-9]\d{9}$/.test(cleanMobile) || !["current", "previous"].includes(kind))
      return NextResponse.json({ error: "Enter the same customer name and valid 10-digit mobile number used for the order." }, { status: 400 });
    const db = adminDb();
    let query = db.from("orders").select("id,status,total,eta_minutes,estimated_ready_at,created_at,order_items(quantity,unit_price,menu_items(name))")
      .eq("customer_name", cleanName).eq("customer_mobile", cleanMobile).order("created_at", { ascending: false }).limit(30);
    query = kind === "current" ? query.not("status", "in", "(delivered,cancelled)") : query.in("status", ["delivered", "cancelled"]);
    const { data, error } = await query;
    if (error) throw error;
    const orders = (data || []).map((o: any) => ({
      id: o.id, status: o.status, total: Number(o.total), eta_minutes: o.eta_minutes,
      estimated_ready_at: o.estimated_ready_at, created_at: o.created_at,
      items: (o.order_items || []).map((x: any) => ({ name: x.menu_items?.name || "Menu item", quantity: x.quantity, unit_price: Number(x.unit_price) }))
    }));
    return NextResponse.json({ orders });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Could not search orders." }, { status: 500 }); }
}
