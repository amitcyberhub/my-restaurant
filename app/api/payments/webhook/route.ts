import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/server-auth";
import { verifyWebhookSignature } from "../../../../lib/razorpay";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    const signature = req.headers.get("x-razorpay-signature") || "";
    if (!verifyWebhookSignature(raw, signature)) return NextResponse.json({ error: "Invalid webhook signature." }, { status: 400 });
    const event = JSON.parse(raw);
    const payment = event.payload?.payment?.entity;
    if (!payment?.order_id) return NextResponse.json({ received: true });
    const db = adminDb();
    if (event.event === "payment.captured") {
      const { error } = await db.from("orders").update({ payment_status: "paid", razorpay_payment_id: payment.id, status: "new" }).eq("razorpay_order_id", payment.order_id).eq("payment_status", "pending");
      if (error) throw error;
    } else if (event.event === "payment.failed") {
      const { error } = await db.from("orders").update({ payment_status: "failed", status: "cancelled" }).eq("razorpay_order_id", payment.order_id).eq("payment_status", "pending");
      if (error) throw error;
    }
    return NextResponse.json({ received: true });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Webhook processing failed." }, { status: 500 }); }
}
