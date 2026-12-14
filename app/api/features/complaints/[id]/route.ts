import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, role, db } = await requireRole(req, ["owner", "manager"]);
    const { id } = await params;
    const body = await req.json();
    const status = String(body.status || "");
    const notes = String(body.resolution_notes || "").trim().slice(0, 1500);
    if (!["pending", "in_progress", "solved"].includes(status))
      return NextResponse.json({ error: "Invalid complaint status." }, { status: 400 });
    const { data: complaint, error: readError } = await db.from("restaurant_complaints")
      .select("id,status").eq("id", id).maybeSingle();
    if (readError || !complaint) return NextResponse.json({ error: "Complaint not found." }, { status: 404 });
    const { error } = await db.from("restaurant_complaints").update({
      status, resolution_notes: notes, handled_by: user.id, handled_by_role: role, updated_at: new Date().toISOString()
    }).eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Complaint update failed." }, { status: 401 });
  }
}
