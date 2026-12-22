import { NextResponse } from "next/server";
import { requireRole } from "../../../../lib/server-auth";
export async function POST(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const { email, role } = await req.json();
    if (typeof email !== "string" || !email.includes("@") || !["manager","cashier","kitchen","waiter"].includes(role))
      return NextResponse.json({ error: "Enter a valid email and staff role." }, { status: 400 });
    const { data, error } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (!user) return NextResponse.json({ error: "Create the staff account in Supabase Authentication first." }, { status: 404 });
    const { error: updateError } = await db.from("profiles").upsert({ id: user.id, full_name: String(user.user_metadata?.full_name || email.split("@")[0]), role });
    if (updateError) throw updateError;
    return NextResponse.json({ ok: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Role update failed." }, { status: 401 }); }
}
