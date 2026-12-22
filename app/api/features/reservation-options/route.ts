import { NextResponse } from "next/server";
import { adminDb, requireRole } from "../../../../lib/server-auth";
export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const db = adminDb();
    const { data, error } = await db.from("reservation_options").select("id,option_type,label,is_active,sort_order").eq("is_active", true).order("sort_order").order("label");
    if (error) throw error;
    return NextResponse.json({ options: data || [] });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Could not load reservation options." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const body = await req.json();
    const type = String(body.option_type || "");
    const label = String(body.label || "").trim().replace(/\s+/g, " ").slice(0, 60);
    const active = body.is_active;
    const sort = Number.isInteger(body.sort_order) ? body.sort_order : 0;
    if (!["occasion", "seating"].includes(type) || label.length < 2 || typeof active !== "boolean") {
      return NextResponse.json({ error: "Enter a valid option type, label and status." }, { status: 400 });
    }
    if (body.id) {
      const { data, error } = await db.from("reservation_options").update({ label, is_active: active, sort_order: sort, updated_at: new Date().toISOString() }).eq("id", body.id).eq("option_type", type).select().single();
      if (error) throw error;
      return NextResponse.json({ option: data });
    }
    const { data, error } = await db.from("reservation_options").upsert({ option_type: type, label, is_active: active, sort_order: sort }, { onConflict: "option_type,label" }).select().single();
    if (error) throw error;
    return NextResponse.json({ option: data });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Could not save reservation option." }, { status: 400 });
  }
}
