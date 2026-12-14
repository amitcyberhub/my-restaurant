import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/server-auth";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const db = adminDb();
    const { data, error } = await db.from("orders")
      .select("id,table_number,status,total,payment_status,payment_method,special_instructions,eta_minutes,estimated_ready_at,created_at,order_items(quantity,unit_price,menu_items(name))")
      .eq("id", id).single();
    if (error || !data) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    const [{ data: review }, { data: complaint }] = await Promise.all([
      db.from("restaurant_reviews").select("id").eq("order_id", id).maybeSingle(),
      db.from("restaurant_complaints").select("id,status,resolution_notes").eq("order_id", id).maybeSingle()
    ]);
    return NextResponse.json({
      ...data,
      review_submitted: !!review,
      complaint: complaint || null,
      items: (data.order_items || []).map((x: any) => ({
        name: x.menu_items?.name || "Menu item", quantity: x.quantity, unit_price: Number(x.unit_price)
      }))
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Could not load order." }, { status: 500 });
  }
}
