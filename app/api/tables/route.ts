import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import {
  errorResponse,
  HttpError,
  logActivity,
  requireRole,
} from "../../../lib/server-auth";

export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);

    const { data, error } = await db
      .from("restaurant_tables")
      .select("id, table_number, label, token, is_active, created_at")
      .order("table_number");

    if (error) throw error;

    return NextResponse.json(data || []);
  } catch (e) {
    return errorResponse(e, "Could not load restaurant tables.");
  }
}

export async function POST(req: Request) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const body = await req.json();

    const table_number = Number(body.table_number);
    const label = String(body.label || "").trim();

    if (!Number.isSafeInteger(table_number) || table_number < 1) {
      throw new HttpError(400, "Invalid table number.");
    }

    // Insert only: never replace an existing table's QR token.
    const token = randomBytes(24).toString("hex");

    const { data, error } = await db
      .from("restaurant_tables")
      .insert({
        table_number,
        label: label || `Table ${table_number}`,
        token,
        is_active: true,
      })
      .select("id, table_number, label, token, is_active, created_at")
      .single();

    if (error) throw error;

    await logActivity(db, {
      user_id: user.id,
      action: "table_qr_generated",
      details: { table_number },
    });

    return NextResponse.json(data);
  } catch (e) {
    return errorResponse(e, "Could not create the table QR.");
  }
}

export async function PATCH(req: Request) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const body = await req.json();

    const id = String(body.id || "");
    if (!id) throw new HttpError(400, "Table ID is required.");

    const updates: { label?: string; is_active?: boolean } = {};

    if (typeof body.label === "string") {
      const label = body.label.trim();
      if (!label) throw new HttpError(400, "Table label cannot be empty.");
      updates.label = label;
    }

    if (typeof body.is_active === "boolean") {
      updates.is_active = body.is_active;
    }

    if (!Object.keys(updates).length) {
      throw new HttpError(400, "No valid changes provided.");
    }

    const { data, error } = await db
      .from("restaurant_tables")
      .update(updates)
      .eq("id", id)
      .select("id, table_number, label, token, is_active, created_at")
      .single();

    if (error) throw error;

    await logActivity(db, {
      user_id: user.id,
      action: "table_updated",
      details: { table_number: data.table_number, changes: updates },
    });

    return NextResponse.json(data);
  } catch (e) {
    return errorResponse(e, "Could not update the table.");
  }
}

export async function DELETE(req: Request) {
  try {
    const { user, db } = await requireRole(req, ["owner"]);
    const body = await req.json();

    const id = String(body.id || "");
    if (!id) throw new HttpError(400, "Table ID is required.");

    const { data: table, error: findError } = await db
      .from("restaurant_tables")
      .select("id, table_number")
      .eq("id", id)
      .single();

    if (findError) throw findError;

    const { error } = await db
      .from("restaurant_tables")
      .delete()
      .eq("id", id);

    if (error) throw error;

    await logActivity(db, {
      user_id: user.id,
      action: "table_deleted",
      details: { table_number: table.table_number },
    });

    return NextResponse.json({ success: true });
  } catch (e) {
    return errorResponse(e, "Could not delete the table. It may be linked to existing orders.");
  }
}