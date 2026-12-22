import { NextResponse } from "next/server";
import { isStaffRole, STAFF_ROLES } from "../../../../../lib/permissions";
import { errorResponse, HttpError, logActivity, requireRole } from "../../../../../lib/server-auth";
import { cleanEmail, cleanName, cleanPhone, isUuid } from "../../../../../lib/validation";
import { formatLocal } from "../../../../../lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SELECT = "id,staff_code,full_name,email,phone,role,is_active,created_at,created_by";

async function loadTarget(db: any, id: string) {
  if (!isUuid(id)) throw new HttpError(400, "Invalid staff id.");
  const { data, error } = await db.from("profiles").select(SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new HttpError(404, "Staff member not found.");
  return data;
}

// Owner only. Details + recent activity of one team member.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const { id } = await params;
    const staff = await loadTarget(db, id);
    const { data: au } = await db.auth.admin.getUserById(id);
    const { data: act, error } = await db.from("staff_activity").select("id,action,order_id,details,created_at,user_id,target_user_id")
      .or(`user_id.eq.${id},target_user_id.eq.${id}`).order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    const activity = (act ?? []).map((a: any) => ({ ...a, when: formatLocal(a.created_at), done_to_this_user: a.target_user_id === id && a.user_id !== id }));
    return NextResponse.json({
      staff: { ...staff, email: staff.email || au?.user?.email || null, last_sign_in_at: au?.user?.last_sign_in_at ?? null },
      activity,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return errorResponse(e, "Could not load this staff member."); }
}

// Owner only. Change name, phone, role or active status. Owners themselves cannot be edited here.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const { id } = await params;
    const target = await loadTarget(db, id);
    if (target.role === "owner" || id === user.id) throw new HttpError(403, "Owner accounts cannot be changed from the staff screen.");

    const b = await req.json().catch(() => ({}));
    const patch: Record<string, unknown> = {};
    if ("full_name" in b) patch.full_name = cleanName(b.full_name);
    if ("email" in b) {
      const email = cleanEmail(b.email);
      const { error: authEmailError } = await db.auth.admin.updateUserById(id, { email, email_confirm: true });
      if (authEmailError) throw new HttpError(400, authEmailError.message);
      patch.email = email;
    }
    if ("phone" in b) patch.phone = cleanPhone(b.phone);
    if ("role" in b) {
      if (!isStaffRole(b.role)) throw new HttpError(400, `Role must be one of: ${STAFF_ROLES.join(", ")}.`);
      patch.role = b.role;
    }
    if ("is_active" in b) {
      if (typeof b.is_active !== "boolean") throw new HttpError(400, "is_active must be true or false.");
      patch.is_active = b.is_active;
    }
    if (!Object.keys(patch).length) throw new HttpError(400, "Nothing to update.");
    patch.updated_at = new Date().toISOString();

    const { data, error } = await db.from("profiles").update(patch).eq("id", id).select(SELECT).single();
    if (error) throw error;

    if ("is_active" in patch && patch.is_active !== target.is_active) {
      // Also block the Supabase Auth login itself, so the account cannot sign in or refresh its session.
      const { error: be } = await db.auth.admin.updateUserById(id, { ban_duration: patch.is_active ? "none" : "876000h" });
      if (be) {
        await db.from("profiles").update({ is_active: target.is_active }).eq("id", id); // undo
        throw be;
      }
    }
    const { updated_at: _u, ...changes } = patch;
    await logActivity(db, { user_id: user.id, target_user_id: id, action: "is_active" in patch && Object.keys(changes).length === 1 ? (patch.is_active ? "staff_activated" : "staff_deactivated") : "staff_updated", details: changes });
    return NextResponse.json({ staff: data });
  } catch (e) { return errorResponse(e, "Could not update the staff member."); }
}
