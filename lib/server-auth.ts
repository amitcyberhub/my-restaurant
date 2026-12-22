import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function adminDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error("Supabase server environment is not configured.");
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function errorResponse(error: unknown, fallback = "Request failed.") {
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  console.error("API error:", error);

  return NextResponse.json(
    { error: fallback },
    { status: 500 }
  );
}

type ActivityInput = {
  user_id?: string | null;
  target_user_id?: string | null;
  action: string;
  order_id?: string | null;
  details?: Record<string, unknown>;
  actor_role?: string | null;
  actor_staff_code?: string | null;
  actor_name?: string | null;
};

export async function logActivity(db: any, activity: ActivityInput) {
  try {
    let actor = null as any;
    if (activity.user_id && (!activity.actor_role || !activity.actor_staff_code || !activity.actor_name)) {
      const { data } = await db.from("profiles").select("role,staff_code,full_name").eq("id", activity.user_id).maybeSingle();
      actor = data;
    }
    const { error } = await db.from("staff_activity").insert({
      user_id: activity.user_id ?? null,
      target_user_id: activity.target_user_id ?? null,
      action: activity.action,
      order_id: activity.order_id ?? null,
      details: activity.details ?? {},
      actor_role: activity.actor_role ?? actor?.role ?? null,
      actor_staff_code: activity.actor_staff_code ?? actor?.staff_code ?? null,
      actor_name: activity.actor_name ?? actor?.full_name ?? null,
    });

    if (error) {
      console.error("Activity log failed:", error.message);
    }
  } catch (error) {
    console.error("Activity log failed:", error);
  }
}

export async function requireRole(req: Request, roles: readonly string[]) {
  const token = req.headers
    .get("authorization")
    ?.replace(/^Bearer\s+/i, "");

  if (!token) {
    throw new HttpError(401, "Sign in required.");
  }

  const db = adminDb();

  const { data, error } = await db.auth.getUser(token);

  if (error || !data.user) {
    throw new HttpError(401, "Your session is invalid. Please sign in again.");
  }

  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("id,full_name,role,email,staff_code,is_active")
    .eq("id", data.user.id)
    .single();

  if (profileError || !profile) {
    throw new HttpError(403, "Your staff profile could not be found.");
  }

  if (profile.is_active === false) {
    throw new HttpError(403, "This account is inactive. Contact the owner.");
  }

  if (!roles.includes(profile.role)) {
    throw new HttpError(403, "You do not have permission to perform this action.");
  }

  return {
    user: data.user,
    role: profile.role,
    profile,
    db,
  };
}
