import { NextResponse } from "next/server";
import { adminDb } from "../../../../lib/server-auth";
import { fetchRazorpayPayment, verifyCheckoutSignature } from "../../../../lib/razorpay";
export const runtime = "nodejs";
export async function POST(req: Request) {
  try {
    const { order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    if (![order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === "string" && v.length)) return NextResponse.json({ error: "Missing payment verification fields." }, { status: 400 });
    if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
    const db = adminDb();
    const { data: order, error } = await db.from("orders").select("id,total,razorpay_order_id,payment_status").eq("id", order_id).single();
    if (error || !order || order.razorpay_order_id !== razorpay_order_id) return NextResponse.json({ error: "Order/payment reference mismatch." }, { status: 404 });
    const payment = await fetchRazorpayPayment(razorpay_payment_id);
    if (payment.order_id !== razorpay_order_id || payment.currency !== "INR" || payment.amount !== Math.round(Number(order.total) * 100)) return NextResponse.json({ error: "Payment details do not match this order." }, { status: 400 });
    if (payment.status !== "captured") return NextResponse.json({ error: `Payment is ${payment.status}; the order will be confirmed only after capture.` }, { status: 409 });
    const { error: updateError } = await db.from("orders").update({ payment_status: "paid", razorpay_payment_id, status: "new" }).eq("id", order_id).eq("payment_status", "pending");
    if (updateError) throw updateError;
    return NextResponse.json({ ok: true, order_id });
  } catch (e: any) { return NextResponse.json({ error: e.message || "Payment verification failed." }, { status: 500 }); }
}
