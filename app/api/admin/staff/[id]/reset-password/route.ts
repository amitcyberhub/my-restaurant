import { NextResponse } from "next/server";
import { errorResponse, HttpError, logActivity, requireRole } from "../../../../../../lib/server-auth";
import { checkPassword, isUuid } from "../../../../../../lib/validation";

export const runtime = "nodejs";

// Owner only. Sets a new password for one staff member. The password is handed straight to Supabase Auth
// (which hashes it); it is not stored, logged or returned by this app.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const { id } = await params;
    if (!isUuid(id)) throw new HttpError(400, "Invalid staff id.");
    const { data: target, error } = await db.from("profiles").select("role").eq("id", id).maybeSingle();
    if (error) throw error;
    if (!target) throw new HttpError(404, "Staff member not found.");
    if (target.role === "owner" || id === user.id) throw new HttpError(403, "Owner passwords are changed from the Owner Login > Forgot password flow.");
    const password = checkPassword((await req.json().catch(() => ({}))).password);
    const { error: ue } = await db.auth.admin.updateUserById(id, { password });
    if (ue) throw new HttpError(400, ue.message);
    await logActivity(db, { user_id: user.id, target_user_id: id, action: "password_reset" });
    return NextResponse.json({ ok: true });
  } catch (e) { return errorResponse(e, "Could not reset the password."); }
}
