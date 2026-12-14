import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { role, db } = await requireRole(req, ["owner", "manager", "cashier", "waiter", "kitchen"]);
    const { id } = await params;
    const { status } = await req.json();
    const { data: existing, error: readError } = await db.from("orders").select("payment_status,payment_method,eta_minutes").eq("id", id).single();
    if (readError || !existing) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (status === "confirm_cash_paid") {
      if (!["cashier", "owner"].includes(role)) return NextResponse.json({ error: "Only Cashier or Owner can confirm cash payment." }, { status: 403 });
      if (existing.payment_method !== "cash") return NextResponse.json({ error: "This is not a cash order." }, { status: 400 });
      const { error } = await db.from("orders").update({ payment_status: "paid", status: "new" }).eq("id", id).eq("payment_status", "pending");
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    if (existing.payment_status !== "paid") return NextResponse.json({ error: "Payment must be confirmed before kitchen preparation." }, { status: 409 });
    if (!["new","preparing","ready","delivered","cancelled"].includes(status)) return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    if (role === "kitchen" && !["preparing","ready"].includes(status)) return NextResponse.json({ error: "Kitchen staff can only update preparation status." }, { status: 403 });
    if (role === "waiter" && status !== "delivered") return NextResponse.json({ error: "Waiter can only mark a ready order delivered." }, { status: 403 });
    if (role === "manager" && status === "confirm_cash_paid") return NextResponse.json({ error: "Cashier confirmation required." }, { status: 403 });
    const patch: any = { status };
    if (status === "preparing") {
      const eta = Math.max(1, Math.min(240, Number(existing.eta_minutes || 20)));
      patch.estimated_ready_at = new Date(Date.now() + eta * 60000).toISOString();
    }
    const { error } = await db.from("orders").update(patch).eq("id", id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Update failed." }, { status: 401 }); }
}
