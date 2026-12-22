import { NextResponse } from "next/server";
import { adminDb } from "../../../../../lib/server-auth";
import { fetchRazorpayPayment, verifyCheckoutSignature } from "../../../../../lib/razorpay";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const { reservation_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json();
    if (![reservation_id, razorpay_order_id, razorpay_payment_id, razorpay_signature].every((value) => typeof value === "string" && value.length)) {
      return NextResponse.json({ error: "Missing reservation payment verification fields." }, { status: 400 });
    }
    if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });
    }
    const db = adminDb();
    const { data: reservation, error } = await db.from("restaurant_reservations")
      .select("id,advance_amount,payment_status,razorpay_order_id")
      .eq("id", reservation_id).single();
    if (error || !reservation || reservation.razorpay_order_id !== razorpay_order_id) {
      return NextResponse.json({ error: "Reservation/payment reference mismatch." }, { status: 404 });
    }
    if (reservation.payment_status === "paid") {
      return NextResponse.json({ ok: true, reservation_id });
    }
    const payment = await fetchRazorpayPayment(razorpay_payment_id);
    if (payment.order_id !== razorpay_order_id || payment.currency !== "INR" || payment.amount !== Math.round(Number(reservation.advance_amount) * 100)) {
      return NextResponse.json({ error: "Payment details do not match this reservation." }, { status: 400 });
    }
    if (payment.status !== "captured") {
      return NextResponse.json({ error: `Payment is ${payment.status}; the reservation advance is not confirmed.` }, { status: 409 });
    }
    const { data: updated, error: updateError } = await db.from("restaurant_reservations")
      .update({ payment_status: "paid", razorpay_payment_id, updated_at: new Date().toISOString() })
      .eq("id", reservation_id).eq("payment_status", "pending")
      .select("id,payment_status").maybeSingle();
    if (updateError) throw updateError;
    if (!updated) return NextResponse.json({ error: "Reservation payment status changed. Please contact the restaurant." }, { status: 409 });
    return NextResponse.json({ ok: true, reservation_id });
  } catch (error: any) {
    console.error("[RESERVATION PAYMENT VERIFY]", error);
    return NextResponse.json({ error: error.message || "Reservation payment verification failed." }, { status: 500 });
  }
}
