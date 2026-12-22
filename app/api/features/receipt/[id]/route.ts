import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/server-auth";
export const runtime = "nodejs";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = adminDb();
    const { data, error } = await db.from("orders").select("id,table_number,status,total,discount_amount,coupon_code,payment_status,payment_method,customer_name,customer_mobile,created_at,receipt_restaurant_name,receipt_address,receipt_phone,order_items(quantity,unit_price,menu_items(name))").eq("id", id).single();
    if (error || !data) return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
    if (data.payment_status !== "paid") return NextResponse.json({ error: "Receipt is available after payment confirmation." }, { status: 409 });
    return NextResponse.json({ ...data, items: (data.order_items || []).map((x: any) => ({ name: x.menu_items?.name || "Menu item", quantity: x.quantity, unit_price: Number(x.unit_price) })) });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Receipt unavailable." }, { status: 500 }); }
}
