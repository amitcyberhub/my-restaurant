import { NextResponse } from "next/server";
import { adminDb, requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";
const categories = ["Food Quality Issue", "Wrong Food Delivered", "Missing Item", "Food Not Fresh", "Late Service", "Staff Behaviour", "Other Complaint"];

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const orderId = String(body.order_id || "");
    const name = String(body.customer_name || "").trim();
    const mobile = String(body.customer_mobile || "").replace(/\D/g, "");
    const category = String(body.category || "");
    const details = String(body.details || "").trim().slice(0, 1500);
    if (!orderId || name.length < 2 || !/^[6-9]\d{9}$/.test(mobile) || !categories.includes(category) || details.length < 4)
      return NextResponse.json({ error: "Enter valid customer details, complaint category and description." }, { status: 400 });
    const db = adminDb();
    const { data: order, error } = await db.from("orders").select("id,status,customer_name,customer_mobile").eq("id", orderId).maybeSingle();
    if (error || !order || order.status !== "delivered" || order.customer_mobile !== mobile || order.customer_name?.toLowerCase() !== name.toLowerCase())
      return NextResponse.json({ error: "A matching delivered order is required to submit a complaint." }, { status: 403 });
    const { error: insertError } = await db.from("restaurant_complaints").insert({
      order_id: orderId, customer_name: name, customer_mobile: mobile, category, details
    });
    if (insertError?.code === "23505") return NextResponse.json({ error: "A complaint has already been submitted for this order." }, { status: 409 });
    if (insertError) throw insertError;
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Complaint could not be submitted." }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner", "manager"]);
    const { data, error } = await db.from("restaurant_complaints")
      .select("id,order_id,customer_name,customer_mobile,category,details,status,resolution_notes,handled_by_role,created_at,updated_at")
      .order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return NextResponse.json({ complaints: data || [] });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Complaint access denied." }, { status: 401 });
  }
}
