import { NextResponse } from "next/server";
import { isStaffRole, STAFF_ROLES } from "../../../../lib/permissions";
import { errorResponse, HttpError, logActivity, requireRole } from "../../../../lib/server-auth";
import { checkPassword, cleanEmail, cleanName, cleanPhone } from "../../../../lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner only. List every team member (owners included, read-only) with last sign-in time.
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const { data: profiles, error } = await db.from("profiles").select("id,staff_code,full_name,email,phone,role,is_active,created_at").order("created_at", { ascending: true });
    if (error) throw error;
    const { data: au, error: ae } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (ae) throw ae;
    const byId = new Map(au.users.map((u) => [u.id, u]));
    const staff = (profiles ?? []).map((p: any) => {
      const u = byId.get(p.id);
      return { ...p, email: p.email || u?.email || null, last_sign_in_at: u?.last_sign_in_at ?? null };
    });
    return NextResponse.json({ staff }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return errorResponse(e, "Could not load staff."); }
}


// Owner only. Create a staff login.
export async function POST(req: Request) {
  let createdUserId: string | null = null;
  let db: Awaited<ReturnType<typeof requireRole>>["db"] | null = null;

  try {
    const auth = await requireRole(req, ["owner"]);
    const user = auth.user;
    db = auth.db;

    const b = await req.json().catch(() => ({}));

    const full_name = cleanName(b.full_name);
    const email = cleanEmail(b.email);
    const phone = cleanPhone(b.phone);
    const password = checkPassword(b.password);

    if (!isStaffRole(b.role)) {
      throw new HttpError(
        400,
        `Role must be one of: ${STAFF_ROLES.join(", ")}.`
      );
    }

    // Create Supabase Auth user
    const { data: created, error: ce } =
      await db.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name }
      });

    if (ce || !created?.user) {
      const msg = (ce?.message || "").toLowerCase();

      if (
        msg.includes("already") ||
        msg.includes("registered") ||
        (ce as any)?.code === "email_exists"
      ) {
        throw new HttpError(
          409,
          "An account with this email already exists."
        );
      }

      if (msg.includes("password")) {
        throw new HttpError(400, ce!.message);
      }

      throw ce ?? new Error("User was not created.");
    }

    createdUserId = created.user.id;

    // The auth trigger creates a default waiter profile. Update by user id only;
    // filtering by role caused creation to fail when the trigger/schema default differed.
    const { data: profile, error: pe } = await db
      .from("profiles")
      .update({
        full_name,
        email,
        phone,
        role: b.role,
        is_active: true,
        created_by: user.id,
        updated_at: new Date().toISOString()
      })
      .eq("id", createdUserId)
      .select("id,staff_code,full_name,email,phone,role,is_active,created_at")
      .single();

    if (pe || !profile) throw pe ?? new Error("Could not update the automatically created staff profile.");

    await logActivity(db, {
      user_id: user.id,
      target_user_id: createdUserId,
      action: "staff_created",
      details: { role: b.role, email }
    });

    return NextResponse.json({ staff: profile }, { status: 201 });

  } catch (e) {
    // Roll back Auth user if profile creation failed.
    if (createdUserId && db) {
      const { error: rollbackError } =
        await db.auth.admin.deleteUser(createdUserId);

      if (rollbackError) {
        console.error("[staff-create-rollback]", rollbackError.message);
      }
    }

    return errorResponse(e, "Could not create the staff account.");
  }
}
