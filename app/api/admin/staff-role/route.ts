import { NextResponse } from "next/server";
import { isStaffRole, STAFF_ROLES } from "../../../../lib/permissions";
import { errorResponse, HttpError, logActivity, requireRole } from "../../../../lib/server-auth";

// Legacy endpoint kept for backward compatibility: attach a staff role to an account that already exists in
// Supabase Authentication (the old workflow). New staff should be created from Owner Dashboard > Staff.
export async function POST(req: Request) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const { email, role } = await req.json().catch(() => ({}));
    if (typeof email !== "string" || !email.includes("@") || !isStaffRole(role)) throw new HttpError(400, `Enter a valid email and one of these roles: ${STAFF_ROLES.join(", ")}.`);
    const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    const target = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (!target) throw new HttpError(404, "No account found. Use Staff > Add staff member to create one.");
    const { data: existing } = await db.from("profiles").select("role").eq("id", target.id).maybeSingle();
    if (existing?.role === "owner") throw new HttpError(403, "Owner accounts cannot be changed here.");
    const { error: up } = await db.from("profiles").upsert({ id: target.id, full_name: String(target.user_metadata?.full_name || email.split("@")[0]), email: target.email, role, is_active: true, updated_at: new Date().toISOString() });
    if (up) throw up;
    await db.auth.admin.updateUserById(target.id, { ban_duration: "none" });
    await logActivity(db, { user_id: user.id, target_user_id: target.id, action: "staff_role_assigned", details: { role } });
    return NextResponse.json({ ok: true });
  } catch (e) { return errorResponse(e, "Role update failed."); }
}
