import { NextResponse } from "next/server";
import { adminDb, requireRole } from "../../../../lib/server-auth";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const b = await req.json();
    const name = String(b.customer_name || "").trim();
    const mobile = String(b.customer_mobile || "").replace(/\D/g, "");
    const comment = String(b.comment || "").trim().slice(0, 1200);
    const fields = [b.food_quality, b.food_taste, b.service_rating, b.value_rating].map(Number);
    if (!b.order_id || name.length < 2 || !/^[6-9]\d{9}$/.test(mobile) || fields.some(x => !Number.isInteger(x) || x < 1 || x > 5)) return NextResponse.json({ error: "Please enter valid details and all four 1–5 star ratings." }, { status: 400 });
    const db = adminDb();
    const { data: order, error } = await db.from("orders").select("id,status,customer_name,customer_mobile").eq("id", b.order_id).single();
    if (error || !order || order.status !== "delivered" || order.customer_mobile !== mobile || order.customer_name?.toLowerCase() !== name.toLowerCase()) return NextResponse.json({ error: "A matching delivered order is required to review." }, { status: 403 });
    const { error: insertError } = await db.from("restaurant_reviews").insert({ order_id: b.order_id, customer_name: name, customer_mobile: mobile, food_quality: fields[0], food_taste: fields[1], service_rating: fields[2], value_rating: fields[3], comment });
    if (insertError?.code === "23505") return NextResponse.json({ error: "A review has already been submitted for this order." }, { status: 409 });
    if (insertError) throw insertError;
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Review could not be saved." }, { status: 500 }); }
}
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner", "manager"]);
    const { data, error } = await db.from("restaurant_reviews").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return NextResponse.json({ reviews: data || [] });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Review access denied." }, { status: 401 }); }
}
