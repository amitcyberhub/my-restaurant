
import { NextResponse } from "next/server";
import { dateKey, TZ } from "../../../../lib/dates";
import { ALL_ROLES } from "../../../../lib/permissions";
import {
  errorResponse,
  HttpError,
  logActivity,
  requireRole
} from "../../../../lib/server-auth";

export const runtime = "nodejs";

export const dynamic = "force-dynamic";

// GET: Verify current session and return profile.
export async function GET(req: Request) {
  try {
    const { user, role, profile } =
      await requireRole(req, ALL_ROLES);

    return NextResponse.json({
      id: user.id,
      role,
      full_name: profile.full_name,
      staff_code: profile.staff_code,
      email: profile.email || user.email,
      today: dateKey(new Date()),
      tz: TZ
    });
  } catch (error) {
    return errorResponse(
      error,
      "Could not verify your session."
    );
  }
}

// POST: Verify portal after Supabase login.
export async function POST(req: Request) {
  try {
    const { user, role, profile, db } =
      await requireRole(req, ALL_ROLES);

    const body = await req.json().catch(() => ({}));
    const portal = body?.portal;

    if (!["owner", "staff"].includes(portal)) {
      throw new HttpError(400, "Unknown login portal.");
    }

    if (portal === "owner" && role !== "owner") {
      throw new HttpError(
        403,
        "This account is not an owner account. Please use Staff Login."
      );
    }

    if (portal === "staff" && role === "owner") {
      throw new HttpError(
        403,
        "Owner accounts must use Owner Login."
      );
    }

    // Do not block login on audit logging.
    void logActivity(db, {
      user_id: user.id,
      action: "login",
      details: { portal }
    });

    return NextResponse.json({
      success: true,
      id: user.id,
      role,
      full_name: profile.full_name,
      staff_code: profile.staff_code
    });

  } catch (error) {
    return errorResponse(
      error,
      "Could not verify your session."
    );
  }
}
