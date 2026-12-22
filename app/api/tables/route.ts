
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { requireRole } from "../../../lib/server-auth";

const roles = ["owner", "manager"];
const tableSelect =
  "id,table_number,label,token,is_active,occupancy_status,capacity";

function validCapacity(value: unknown) {
  return (
    Number.isSafeInteger(value) &&
    Number(value) >= 1 &&
    Number(value) <= 30
  );
}

// GET: Load all tables
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, roles);

    const { data, error } = await db
      .from("restaurant_tables")
      .select(tableSelect)
      .order("table_number");

    if (error) throw error;

    return NextResponse.json(data || []);
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not load tables." },
      { status: 401 }
    );
  }
}

// POST: Create a new table without overwriting existing QR tokens
export async function POST(req: Request) {
  try {
    const { db } = await requireRole(req, roles);
    const body = await req.json();

    const table_number = Number(body.table_number);
    const label =
      typeof body.label === "string" && body.label.trim()
        ? body.label.trim()
        : `Table ${table_number}`;

    const capacity =
      body.capacity === undefined ? 4 : body.capacity;

    if (!Number.isSafeInteger(table_number) || table_number < 1) {
      return NextResponse.json(
        { error: "Enter a valid table number." },
        { status: 400 }
      );
    }

    if (!validCapacity(capacity)) {
      return NextResponse.json(
        { error: "Capacity must be a whole number from 1 to 30." },
        { status: 400 }
      );
    }

    const { data, error } = await db
      .from("restaurant_tables")
      .insert({
        table_number,
        label,
        capacity,
        token: randomBytes(24).toString("hex"),
        is_active: true,
      })
      .select(tableSelect)
      .single();

    if (error) throw error;

    return NextResponse.json(data, { status: 201 });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Table could not be saved." },
      { status: 400 }
    );
  }
}

// PATCH: Update label, active status or capacity.
// Never update the existing QR token or table ID.
export async function PATCH(req: Request) {
  try {
    const { db } = await requireRole(req, roles);
    const body = await req.json();

    if (typeof body.id !== "string" || !body.id.trim()) {
      return NextResponse.json(
        { error: "Valid table ID is required." },
        { status: 400 }
      );
    }

    const patch: Record<string, any> = {};

    if (body.label !== undefined) {
      if (typeof body.label !== "string" || !body.label.trim()) {
        return NextResponse.json(
          { error: "Table label cannot be empty." },
          { status: 400 }
        );
      }
      patch.label = body.label.trim();
    }

    if (body.is_active !== undefined) {
      if (typeof body.is_active !== "boolean") {
        return NextResponse.json(
          { error: "Invalid active status." },
          { status: 400 }
        );
      }
      patch.is_active = body.is_active;
    }

    if (body.capacity !== undefined) {
      if (!validCapacity(body.capacity)) {
        return NextResponse.json(
          { error: "Capacity must be a whole number from 1 to 30." },
          { status: 400 }
        );
      }
      patch.capacity = body.capacity;
    }

    if (Object.keys(patch).length === 0) {
      return NextResponse.json(
        { error: "No valid changes provided." },
        { status: 400 }
      );
    }

    const { data, error } = await db
      .from("restaurant_tables")
      .update(patch)
      .eq("id", body.id)
      .select(tableSelect)
      .single();

    if (error) throw error;

    return NextResponse.json({ ok: true, table: data });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Table update failed." },
      { status: 400 }
    );
  }
}

// DELETE: Do not delete tables that have assignments or active holds.
export async function DELETE(req: Request) {
  try {
    const { db } = await requireRole(req, roles);
    const body = await req.json();

    if (typeof body.id !== "string" || !body.id.trim()) {
      return NextResponse.json(
        { error: "Valid table ID is required." },
        { status: 400 }
      );
    }

    const { count: assignmentCount, error: assignmentError } = await db
      .from("reservation_table_assignments")
      .select("id", { count: "exact", head: true })
      .eq("table_id", body.id);

    if (assignmentError) throw assignmentError;

    const { count: holdCount, error: holdError } = await db
      .from("reservation_table_holds")
      .select("id", { count: "exact", head: true })
      .eq("table_id", body.id);

    if (holdError) throw holdError;

    if ((assignmentCount || 0) > 0 || (holdCount || 0) > 0) {
      return NextResponse.json(
        { error: "This table has reservation records or holds and cannot be deleted." },
        { status: 409 }
      );
    }

    const { error } = await db
      .from("restaurant_tables")
      .delete()
      .eq("id", body.id);

    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json(
      { error: e.message || "Could not delete table." },
      { status: 400 }
    );
  }
}
