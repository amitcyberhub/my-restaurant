import { NextResponse } from "next/server";
import { requireRole, HttpError } from "../../../../../lib/server-auth";

function handleError(error: any, label: string) {
  console.error(label, {
    message: error?.message,
    code: error?.code,
    details: error?.details,
    hint: error?.hint,
    status: error?.status,
  });

  const status =
    error instanceof HttpError ? error.status : 500;

  return NextResponse.json(
  {
    error: error instanceof HttpError
      ? error.message
      : "Database operation failed.",
    debug: error instanceof HttpError
      ? undefined
      : {
          message: error?.message,
          code: error?.code,
          details: error?.details,
          hint: error?.hint,
        },
  },
  { status }
);
}

export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);

    const { data, error } = await db
      .from("restaurant_offers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) throw error;

    return NextResponse.json({ offers: data || [] });
  } catch (error: any) {
    return handleError(error, "[MANAGER OFFERS GET ERROR]");
  }
}

export async function POST(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const b = await req.json();

    const code = String(b.code || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "")
      .slice(0, 24);

    const title = String(b.title || "")
      .trim()
      .slice(0, 100);

    const discount_type =
      b.discount_type === "fixed" ? "fixed" : "percent";

    const discount_value = Number(b.discount_value);
    const min_order = Math.max(0, Number(b.min_order || 0));

    if (
      !code ||
      !title ||
      !Number.isFinite(discount_value) ||
      discount_value <= 0 ||
      (discount_type === "percent" && discount_value > 100)
    ) {
      return NextResponse.json(
        { error: "Enter a valid coupon code, title and discount." },
        { status: 400 }
      );
    }

    const { data, error } = await db
      .from("restaurant_offers")
      .insert({
        code,
        title,
        description: String(b.description || "").slice(0, 500),
        image_url: b.image_url ? String(b.image_url).slice(0, 2000) : null,
        discount_type,
        discount_value,
        min_order,
        max_discount: b.max_discount
          ? Number(b.max_discount)
          : null,
        starts_at: b.starts_at || null,
        ends_at: b.ends_at || null,
        usage_limit: b.usage_limit
          ? Number(b.usage_limit)
          : null,
        is_active: true,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ offer: data });
  } catch (error: any) {
    return handleError(error, "[MANAGER OFFERS POST ERROR]");
  }
}

export async function PATCH(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const b = await req.json();

    if (!b.id || typeof b.is_active !== "boolean") {
      return NextResponse.json(
        { error: "Offer ID and active state required." },
        { status: 400 }
      );
    }

    const { error } = await db
      .from("restaurant_offers")
      .update({ is_active: b.is_active })
      .eq("id", b.id);

    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return handleError(error, "[MANAGER OFFERS PATCH ERROR]");
  }
}
