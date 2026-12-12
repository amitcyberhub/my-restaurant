import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import type { Role } from "./permissions";

export const runtime = "nodejs";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "HttpError";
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
      detectSessionInUrl: false
    }
  });
}

export type Profile = {
  role: Role;
  is_active: boolean;
  full_name: string | null;
  staff_code: string | null;
  email: string | null;
  phone: string | null;
};

export async function requireRole(
  req: Request,
  roles: readonly Role[]
) {
  const authorization = req.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();

  if (!token) {
    throw new HttpError(401, "Sign in required.");
  }

  const db = adminDb();

  const { data: authData, error: authError } =
    await db.auth.getUser(token);

  if (authError || !authData.user) {
    throw new HttpError(
      401,
      "Session expired. Please sign in again."
    );
  }

  const { data: profile, error } = await db
    .from("profiles")
    .select("role,is_active,full_name,staff_code,email,phone")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (error) {
    console.error("[profile-verification]", error.message);
    throw new HttpError(500, "Unable to verify account profile.");
  }

  if (!profile) {
    throw new HttpError(
      403,
      "Account profile not found. Contact the owner."
    );
  }

  if (!profile.is_active) {
    throw new HttpError(
      403,
      "Account inactive. Contact the owner."
    );
  }

  if (!roles.includes(profile.role as Role)) {
    throw new HttpError(
      403,
      "You do not have permission to access this portal."
    );
  }

  return {
    user: authData.user,
    role: profile.role as Role,
    profile: profile as Profile,
    db
  };
}

export async function logActivity(
  db: ReturnType<typeof adminDb>,
  entry: {
    user_id: string | null;
    action: string;
    target_user_id?: string | null;
    order_id?: string | null;
    details?: Record<string, unknown>;
  }
) {
  try {
    const { error } = await db.from("staff_activity").insert({
      user_id: entry.user_id,
      action: entry.action,
      target_user_id: entry.target_user_id ?? null,
      order_id: entry.order_id ?? null,
      details: entry.details ?? {}
    });

    if (error) {
      console.error("[activity-log]", error.message);
    }
  } catch (error) {
    console.error("[activity-log]", error);
  }
}

export function errorResponse(
  error: unknown,
  fallback = "Something went wrong."
) {
  if (error instanceof HttpError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.status }
    );
  }

  const err = error as {
    message?: string;
    code?: string;
  } | null;

  console.error("[api-error]", err?.code, err?.message);

  return NextResponse.json(
    {
      error:
        process.env.NODE_ENV === "development" && err?.message
          ? `${fallback} (${err.message})`
          : fallback
    },
    { status: 500 }
  );
}
